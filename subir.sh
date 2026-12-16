#!/usr/bin/env bash
# Sobe o ambiente local: infra compartilhada, autenticação, API e as três aplicações.
set -euo pipefail

raiz=$(cd "$(dirname "$0")" && pwd)
cd "$raiz"

if ! docker info >/dev/null 2>&1; then
  echo "Docker inacessível. Abra um login novo para o grupo docker valer." >&2
  exit 1
fi

porta_livre_ou_nossa() {
  local porta=$1 container=$2
  local escuta id
  escuta=$(ss -ltnH "sport = :${porta}" || true)
  if [[ -z "$escuta" ]]; then
    return 0
  fi
  id=$(docker ps -q -f "name=^/${container}$" -f status=running)
  if [[ -n "$id" ]]; then
    return 0
  fi
  echo "Porta ${porta} ocupada e o container ${container} não está no ar." >&2
  echo "$escuta" >&2
  return 1
}

porta_livre_ou_nossa 5432 todasaude-postgres
porta_livre_ou_nossa 6379 todasaude-redis
porta_livre_ou_nossa 9092 todasaude-kafka
porta_livre_ou_nossa 9010 todasaude-minio
porta_livre_ou_nossa 9011 todasaude-minio
porta_livre_ou_nossa 4020 todasaude-autenticacao
porta_livre_ou_nossa 4010 todasaude-api
porta_livre_ou_nossa 3011 todasaude-paciente
porta_livre_ou_nossa 3012 todasaude-atendimento
porta_livre_ou_nossa 3013 todasaude-gestao

subir() {
  local arquivo=$1
  echo "sobe ${arquivo}"
  docker compose -f "$arquivo" up -d --wait
}

subir dev/compartilhado/docker-compose.yml
subir services/autenticacao/docker-compose.yml

pids=()
for arquivo in \
  services/api/docker-compose.yml \
  apps/paciente/docker-compose.yml \
  apps/atendimento/docker-compose.yml \
  apps/gestao/docker-compose.yml
do
  echo "sobe ${arquivo}"
  docker compose -f "$arquivo" up -d --wait &
  pids+=("$!")
done

falha=0
for pid in "${pids[@]}"; do
  wait "$pid" || falha=1
done
if [[ "$falha" -ne 0 ]]; then
  echo "Alguma aplicação não subiu. Veja: docker ps -a" >&2
  exit 1
fi

cat <<'EOF'
Paciente      http://localhost:3011
Atendimento   http://localhost:3012
Gestão        http://localhost:3013
API           http://localhost:4010
Autenticação  http://localhost:4020
MinIO         http://localhost:9011
EOF
