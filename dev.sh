#!/usr/bin/env bash
# Ambiente dev local.
#
# Regra: o stack Docker só sobe a partir do checkout da branch `dev`. Toda task
# nasce em um worktree próprio, termina em PR contra `dev` e é testada no ambiente
# dev depois do merge. A `main` só recebe `dev` por `./dev.sh promote`.
#
#   ./dev.sh task <numero> <slug>   worktree novo da task, a partir de origin/dev
#   ./dev.sh pr [titulo]            publica a branch atual e abre PR contra dev
#   ./dev.sh sync                   atualiza o checkout dev e recria o stack
#   ./dev.sh status                 mostra o que o ambiente está rodando
#   ./dev.sh seed [campanhas|unidades|pacientes]  cria dados de exemplo no ambiente dev (idempotente)
#   ./dev.sh promote                abre PR de dev para main
#
# Pode ser chamado de qualquer worktree do repositório.
set -euo pipefail

aqui=$(cd "$(dirname "$0")" && pwd)

die() {
  echo "$*" >&2
  exit 1
}

precisa() {
  command -v "$1" >/dev/null 2>&1 || die "Falta o comando: $1"
}

# Raiz do worktree que está na branch dev.
raiz_dev() {
  local caminho="" linha
  while IFS= read -r linha; do
    case "$linha" in
      "worktree "*) caminho=${linha#worktree } ;;
      "branch refs/heads/dev") echo "$caminho"; return 0 ;;
    esac
  done < <(git -C "$aqui" worktree list --porcelain)
  die "Nenhum worktree está na branch dev. Crie com: git worktree add ../toda-saude-municipal-ia-dev dev"
}

docker_ok() {
  docker info >/dev/null 2>&1 || die "Docker inacessível. Abra um login novo para o grupo docker valer."
}

repo_gh() {
  git -C "$aqui" remote get-url origin | sed -E 's#(git@github.com:|https://github.com/)##; s#\.git$##'
}

cmd_task() {
  local numero=${1:-} slug=${2:-}
  [[ "$numero" =~ ^[a-z0-9]+$ && "$slug" =~ ^[a-z0-9-]+$ ]] || die "Uso: ./dev.sh task <numero-do-card|fix> <slug-em-minusculas>"
  local dev pai branch destino
  dev=$(raiz_dev)
  pai=$(dirname "$dev")
  branch="feat/${numero}-${slug}"
  destino="${pai}/toda-saude-municipal-ia-${numero}-${slug}"
  [[ ! -e "$destino" ]] || die "Já existe: ${destino}"
  git -C "$dev" fetch -q origin
  git -C "$dev" worktree add -b "$branch" "$destino" origin/dev
  git -C "$destino" branch --set-upstream-to=origin/dev "$branch" >/dev/null 2>&1 || true
  cat <<EOF
Worktree da task: ${destino}
Branch:           ${branch} (a partir de origin/dev)

Desenvolva e rode testes unitários aí. Não suba o stack desse diretório.
Ao terminar:  ./dev.sh pr "Título da PR"
Depois do merge em dev:  ./dev.sh sync   e teste no ambiente dev.
EOF
}

cmd_pr() {
  precisa gh
  local branch
  branch=$(git -C "$PWD" branch --show-current 2>/dev/null) || die "Rode de dentro do worktree da task."
  [[ -n "$branch" ]] || die "HEAD solto. Entre no worktree da task."
  [[ "$branch" != "dev" && "$branch" != "main" ]] || die "Você está em ${branch}. Rode do worktree da task."
  if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
    die "Há alterações sem commit em ${branch}. Faça o commit antes."
  fi
  git push -u origin "$branch"
  local titulo=${1:-}
  if [[ -n "$titulo" ]]; then
    gh pr create --repo "$(repo_gh)" --base dev --head "$branch" --title "$titulo" --fill-verbose
  else
    gh pr create --repo "$(repo_gh)" --base dev --head "$branch" --fill
  fi
}

verificar_mounts() {
  local dev=$1 nome fonte
  for nome in todasaude-api todasaude-autenticacao todasaude-gestao todasaude-paciente todasaude-atendimento; do
    fonte=$(docker inspect "$nome" --format '{{range .Mounts}}{{.Source}}{{end}}' 2>/dev/null || true)
    if [[ -z "$fonte" ]]; then
      echo "  $nome: parado"
    elif [[ "$fonte" != "$dev" ]]; then
      echo "  $nome: MOUNT FORA DO DEV (${fonte})"
      return 1
    else
      echo "  $nome: ok"
    fi
  done
}

esperar_autenticacao() {
  local i code
  echo "aguarda autenticação em :4020 (primeira subida instala dependências)"
  for i in $(seq 1 60); do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://127.0.0.1:4020/health || true)
    [[ "$code" == "200" ]] && return 0
    sleep 4
  done
  echo "A autenticação não respondeu em 4 min. Veja: docker logs todasaude-autenticacao" >&2
  return 1
}

cmd_sync() {
  docker_ok
  local dev branch sha
  dev=$(raiz_dev)
  cd "$dev"
  if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
    git status --short --untracked-files=no >&2
    die "O checkout dev tem alterações locais. Código não nasce aqui: mova para uma task (./dev.sh task) ou descarte."
  fi

  echo "fetch origin"
  git fetch -q origin
  git merge --ff-only origin/dev
  sha=$(git rev-parse --short HEAD)
  echo "dev em ${sha}"

  # Sem --wait: minio-init e kafka-init são one-shot e saem com 0.
  echo "infra compartilhada"
  docker compose -f dev/compartilhado/docker-compose.yml up -d

  echo "recria autenticação"
  docker compose -f services/autenticacao/docker-compose.yml up -d --force-recreate

  local pids=() arquivo falha=0 pid
  for arquivo in \
    services/api/docker-compose.yml \
    apps/paciente/docker-compose.yml \
    apps/atendimento/docker-compose.yml \
    apps/gestao/docker-compose.yml
  do
    echo "recria ${arquivo}"
    docker compose -f "$arquivo" up -d --force-recreate &
    pids+=("$!")
  done
  for pid in "${pids[@]}"; do
    wait "$pid" || falha=1
  done
  [[ "$falha" -eq 0 ]] || die "Alguma aplicação não subiu. Veja: docker ps -a"

  esperar_autenticacao || true
  echo "mounts"
  verificar_mounts "$dev" || die "Há container montando código de fora do dev. Rode ./dev.sh sync de novo."

  cat <<EOF

dev ${sha}  (${dev})
Paciente      http://localhost:3011
Atendimento   http://localhost:3012
Gestão        http://localhost:3013
API           http://localhost:4010
Autenticação  http://localhost:4020   login dev: gestao / gestao
MinIO         http://localhost:9011
EOF
}

cmd_status() {
  local dev
  dev=$(raiz_dev)
  git -C "$dev" fetch -q origin
  local atras adiante
  atras=$(git -C "$dev" rev-list --count HEAD..origin/dev)
  adiante=$(git -C "$dev" rev-list --count origin/dev..HEAD)
  echo "checkout dev: ${dev}"
  echo "HEAD $(git -C "$dev" rev-parse --short HEAD) | atrás de origin/dev: ${atras} | à frente: ${adiante}"
  if [[ -n "$(git -C "$dev" status --porcelain --untracked-files=no)" ]]; then
    echo "ATENÇÃO: alterações locais no checkout dev:"
    git -C "$dev" status --short --untracked-files=no
  fi
  echo "dev em relação à main: $(git -C "$dev" rev-list --count origin/main..origin/dev) commit(s) à frente"
  if docker info >/dev/null 2>&1; then
    echo "stack:"
    verificar_mounts "$dev" || true
    echo "api /health: $(curl -s --max-time 3 http://127.0.0.1:4010/health || echo fora)"
  else
    echo "Docker inacessível."
  fi
}

cmd_promote() {
  precisa gh
  local dev
  dev=$(raiz_dev)
  git -C "$dev" fetch -q origin
  [[ "$(git -C "$dev" rev-list --count origin/main..origin/dev)" -gt 0 ]] || die "dev não tem nada novo em relação à main."
  gh pr create --repo "$(repo_gh)" --base main --head dev \
    --title "Promove dev para main" \
    --body "Tudo o que está em \`dev\` e foi testado no ambiente dev local."
}

cmd_seed() {
  precisa node
  local alvo=${1:-tudo}
  case "$alvo" in
    campanhas) node "$aqui/dev/semente/campanhas.mjs" ;;
    unidades) node "$aqui/dev/semente/unidades.mjs" ;;
    pacientes) node "$aqui/dev/semente/pacientes.mjs" ;;
    tudo)
      node "$aqui/dev/semente/campanhas.mjs"
      node "$aqui/dev/semente/unidades.mjs"
      node "$aqui/dev/semente/pacientes.mjs"
      ;;
    *) die "Uso: ./dev.sh seed [campanhas|unidades|pacientes]" ;;
  esac
}

main() {
  local cmd=${1:-}
  shift || true
  case "$cmd" in
    task) cmd_task "$@" ;;
    pr) cmd_pr "$@" ;;
    sync) cmd_sync ;;
    status) cmd_status ;;
    seed) cmd_seed "$@" ;;
    promote) cmd_promote ;;
    *) sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//' ;;
  esac
}

# Bash lê o script aos poucos e o `sync` faz fast-forward no próprio arquivo:
# nada abaixo desta linha pode ser executado.
main "$@"
exit $?
