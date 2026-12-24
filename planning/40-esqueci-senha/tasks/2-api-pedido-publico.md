❌ Status: Not Started
Onda: 2
Depende de: 1
Toca: `services/api/src/senha/pedidos.service.ts`, `services/api/src/senha/pedidos.controller.ts`, `services/api/src/app.module.ts`, `services/api/test/pedidos-senha.test.ts`, `services/api/test/clientes-isolamento.test.ts`
Camada: back

# Task 2: API — pedido público em POST /senha/esqueci

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/40-esqueci-senha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (`feat/40-esqueci-senha-dev`), already checked out by the `implementar` step.

This is task 2 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. É a única desta onda.

Premissas em que esta task se apoia (`## Premissas medidas` da spec e medição do planejamento em 24 dez 2026):
- Premissas "As rotas deste card não existem", "`lock_timeout` limita a espera na rota pública" e "`usuario.email` está em minúsculas".
- A varredura de rotas de `clientes-isolamento.test.ts` (linha 1996) falha com rota nova que não esteja em `EXCECOES` nem em `ROTAS_PERCORRIDAS`.

Sem `node_modules` na worktree, rode `pnpm install --frozen-lockfile` na raiz antes de tudo.

## Scope

Seções da spec: em `### Serviço services/api/src/senha/pedidos.service.ts`, as constantes e `pedirNovaSenha`; em `### Controller`, a classe, o registro em `app.module.ts` e só a rota `POST /senha/esqueci`.

- Exportar só as constantes que esta rota usa; as da gestão entram na task 3.
- Em `pedidos-senha.test.ts`, todos os casos de **C1** que ainda faltam (os de `normalizarOrigem` e `lerTrustProxy` já existem), no molde de `clientes-isolamento.test.ts`: `AppModule` compilado, portas falsas que registram as chamadas, clientes A e B. As tasks 3 e 4 reusam esse ambiente.
- Em `clientes-isolamento.test.ts`, só a linha `POST /senha/esqueci` em `EXCECOES`.

Fora: as três rotas da gestão, `GET /eu`, telas.

## Verification

- Commands that must pass, a partir da raiz:
  - `node --test services/api/test/pedidos-senha.test.ts services/api/test/clientes-isolamento.test.ts`
  - `services/api/node_modules/typescript/bin/tsc -p services/api --noEmit --pretty false --incremental false`
- Acceptance criteria covered: C1, na parte da API.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #40`.
