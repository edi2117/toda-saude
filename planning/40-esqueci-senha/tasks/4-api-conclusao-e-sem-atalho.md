❌ Status: Not Started
Onda: 4
Depende de: 3
Toca: `services/api/src/eu.ts`, `services/api/src/profissionais/profissionais.service.ts`, `services/api/src/profissionais/profissionais.controller.ts`, `services/api/test/pedidos-senha.test.ts`, `services/autenticacao/src/aplicacao/contas.ts`, `services/autenticacao/test/redefinir-gestao.spec.ts`
Camada: back

# Task 4: API e autenticação — conclusão no GET /eu, redefinição direta só do paciente e trava da senha do convite

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/40-esqueci-senha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (`feat/40-esqueci-senha-dev`), already checked out by the `implementar` step.

This is task 4 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. A task 5 (telas da gestão) corre nesta onda.

Premissas em que esta task se apoia (`## Premissas medidas` da spec e medição do planejamento em 24 dez 2026):
- Premissas "O bypass existe" e "Trocar pela definitiva limpa a marca e derruba a sessão".
- O caso de sucesso de `redefinir-gestao.spec.ts` usa o papel desconhecido `profissional`; ele passa a `cidadao`, como a spec manda.
- `npm test` em `services/autenticacao` está verde hoje (13 casos).

Sem `node_modules` na worktree, rode `pnpm install --frozen-lockfile` na raiz antes de tudo.

## Scope

Seções da spec: `### Conclusão no GET /eu`, `### Senha do convite` e `### Serviço de autenticação`.

- Em `pedidos-senha.test.ts`, os casos de **C3** e de **Senha do convite** do `## Plano de testes`.
- Em `redefinir-gestao.spec.ts`, os casos de **C5**.

Fora: concluir o pedido em `PUT /atendimento/senha` (descartado na spec), telas, o botão da ficha (task 5), prazo dos `fetch`.

## Verification

- Commands that must pass, a partir da raiz:
  - `node --test services/api/test/*.test.ts`
  - `npm --prefix services/autenticacao test`
  - `services/api/node_modules/typescript/bin/tsc -p services/api --noEmit --pretty false --incremental false`
- Acceptance criteria covered: C3, na parte da API, e C5, na parte da autenticação e da rota do convite.
- Falha conhecida: `services/api/test/clientes.test.ts` já falha em `origin/dev` `003d145` antes deste card: o `after` (linha 307) exige que o banco `todasaude` local não tenha a `010_cliente.sql`, e ele já tem. Os 11 casos passam; só esse gancho falha. É a única falha admitida na suíte inteira. Não a corrija aqui.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #40`.
