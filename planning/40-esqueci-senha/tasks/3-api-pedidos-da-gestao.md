❌ Status: Not Started
Onda: 3
Depende de: 2
Toca: `services/api/src/senha/pedidos.service.ts`, `services/api/src/senha/pedidos.controller.ts`, `services/api/test/pedidos-senha.test.ts`, `services/api/test/clientes-isolamento.test.ts`
Camada: back

# Task 3: API — listar, aprovar e marcar pedido como suspeito

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/40-esqueci-senha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (`feat/40-esqueci-senha-dev`), already checked out by the `implementar` step.

This is task 3 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. É a única desta onda.

Premissas em que esta task se apoia (`## Premissas medidas` da spec e medição do planejamento em 24 dez 2026):
- Premissa "Senha temporária marca a conta e derruba as sessões".
- `escopoDoCliente` devolve texto vazio para admin e, para gestor, `<alias>.cliente_id = $n`, empurrando o valor na lista (`services/api/src/auth/guard.ts`).
- `atualizarProfissional` já trava com `for update of p, u` e chama `atualizarLogin` dentro da transação (`profissionais.service.ts`): é com essa trava em `u` que a aprovação serializa.

Sem `node_modules` na worktree, rode `pnpm install --frozen-lockfile` na raiz antes de tudo.

## Scope

Seções da spec: em `### Serviço …/pedidos.service.ts`, "Autorização das três rotas da gestão", `listarPedidosSenha`, `aprovarPedidoSenha`, `marcarPedidoSuspeito`, a auditoria e as constantes que faltam; em `### Controller`, `GET /pedidos-senha`, `POST /pedidos-senha/:id/aprovar` e `POST /pedidos-senha/:id/suspeito`.

- Em `pedidos-senha.test.ts`, todos os casos de **C2** e **C4** do `## Plano de testes`.
- Em `clientes-isolamento.test.ts`, as três rotas em `ROTAS_PERCORRIDAS`.

Não altera `pedirNovaSenha` nem `POST /senha/esqueci`. Fora: conclusão no `GET /eu` e rota da senha do convite (task 4), telas.

## Verification

- Commands that must pass, a partir da raiz:
  - `node --test services/api/test/pedidos-senha.test.ts services/api/test/clientes-isolamento.test.ts services/api/test/profissionais.test.ts`
  - `services/api/node_modules/typescript/bin/tsc -p services/api --noEmit --pretty false --incremental false`
- Acceptance criteria covered: C2 e C4, na parte da API.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #40`.
