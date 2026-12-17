❌ Status: Not Started
Onda: 5
Depende de: 3, 5, 6
Toca: `apps/atendimento/app/agenda/expediente/`
Camada: front

# Task 8: Tela de expediente e bloqueios

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/73-agendar-consultas-na-recepcao/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 8 of 8. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui.

Premissas da spec em que esta task se apoia: CORS aceita `PUT` e `DELETE` do app de atendimento; a branch roda em tela sem tocar o stack dev.

## Scope

Seção *Tela `/agenda/expediente`* da spec, inteira: `page.tsx` e `expediente.tsx`, com a escolha do profissional, os sete dias, `Salvar expediente`, a lista de bloqueios com remoção em dois passos e o formulário de bloqueio. Mesmas regras de sessão de `/agenda`.

Usa o cliente HTTP da task 6, `sessao.ts` e as classes de `globals.css` da task 5, sem editar nenhum deles.

Fora desta task: `/agenda` e seus modais (a task 7 mexe neles agora, em outra worktree), `globals.css`, o cliente HTTP e a API.

## Verification

Preparo, a partir da raiz da worktree. `pnpm` não está no PATH desta máquina: onde a spec escreve `pnpm`, use `npx -y pnpm@9.15.9`.

```bash
npx -y pnpm@9.15.9 install --frozen-lockfile
(cd services/autenticacao && npx prisma generate)   # sem isto o typecheck da autenticação falha
```

```bash
npx -y pnpm@9.15.9 --filter @todasaude/atendimento exec tsc --noEmit
(cd apps/atendimento && npx next build)
```

Verificação em tela: suba os três processos do "Roteiro em tela" da spec, na ordem de lá, trocando o que é compartilhado para não bater em outra task nem no stack dev: banco `todasaude_card73_t8`, `REDIS_URL` na base `8`, autenticação na porta `4128`, API na `4118`, tela na `3118`. Chrome com perfil temporário e `--disable-web-security`. Comece com `dropdb --if-exists` do banco desta task e `createdb`: o `db push` exige banco vazio, e só pode rodar contra ele. Se uma porta da task já estiver ocupada, descubra de quem é antes de qualquer coisa; só encerre processo desta task. Prints ficam fora da árvore do repositório e o caminho vai no resumo. No fim, encerre só os processos que esta task abriu (por PID), apague o banco e as chaves `sess*` da base `8`.

Passos: 1, 2 e 3 do roteiro. Depois: recarregar e ver o que foi gravado; conferir em `/agenda` que a grade reflete o expediente e o bloqueio; intervalos sobrepostos mostram o erro sem perder o digitado; com uma consulta futura criada pela API, expediente e bloqueio que a atingem mostram o 409 e nada muda ao recarregar; remover o bloqueio nos dois passos; salvar com a API lenta (interceptada no Chrome) não envia duas vezes; 900 px de largura sem rolagem horizontal da página.

Acceptance criteria covered: 4 (tela).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables
- [ ] Banco, processos e chaves de Redis criados por esta task apagados

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #73`.
