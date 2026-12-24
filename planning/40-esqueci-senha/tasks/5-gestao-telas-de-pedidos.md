❌ Status: Not Started
Onda: 4
Depende de: 3
Toca: `packages/api-client/src/senha.ts`, `packages/api-client/src/profissionais.ts`, `packages/api-client/src/index.ts`, `apps/gestao/app/cadastros/profissionais/page.tsx`, `apps/gestao/app/cadastros/profissionais/pedidos-senha/page.tsx`, `apps/gestao/app/cadastros/profissionais/[id]/page.tsx`, `apps/gestao/app/(publico)/entrar/esqueci/formulario.tsx`, `apps/gestao/test/pedidos-senha.test.ts`
Camada: front

# Task 5: Gestão — api-client, contador, tela de pedidos e senha do convite na ficha

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/40-esqueci-senha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (`feat/40-esqueci-senha-dev`), already checked out by the `implementar` step.

This is task 5 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. A task 4 (conclusão no `GET /eu` e autenticação) corre nesta onda.

Premissas em que esta task se apoia (`## Premissas medidas` da spec e medição do planejamento em 24 dez 2026):
- `emitirSenhaTemporaria` já existe no api-client e a rota já respeita o cliente do gestor (seção `### Gestão`).
- `node --test apps/gestao/test/*.test.ts` está verde hoje (52 casos), e as suítes leem os arquivos a partir da raiz.
- `packages/api-client` não tem TypeScript próprio: o typecheck dele é o de `apps/gestao`, que o importa.

Sem `node_modules` na worktree, rode `pnpm install --frozen-lockfile` na raiz antes de tudo.

## Scope

Seções da spec: `### api-client` e `### Gestão` inteiras.

- `apps/gestao/test/pedidos-senha.test.ts` com os casos de **Telas** do `## Plano de testes` que são da gestão.

Fora: `cadastros/profissionais/novo/page.tsx` e `apps/gestao/test/clientes.test.ts` (só a task 7 pode tocá-los), `apps/atendimento`, qualquer rota da API.

## Verification

- Commands that must pass, a partir da raiz:
  - `node --test apps/gestao/test/*.test.ts`
  - `apps/gestao/node_modules/typescript/bin/tsc -p apps/gestao --noEmit --pretty false --incremental false`
- Acceptance criteria covered: C2 (contador, tela, senha mostrada uma vez), C3 (data da conclusão na lista) e C5 (botão `Gerar senha temporária`), na parte da tela.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #40`.
