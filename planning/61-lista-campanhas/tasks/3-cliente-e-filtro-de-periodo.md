❌ Status: Not Started

# Task 3: Cliente `baixarImagemCampanha` e filtro de período

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/61-lista-campanhas/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia-lista-campanhas-componente/` directory of the workspace (`toda_saude/`) — **its own git worktree of the repo**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out).

This is task 3 of 6. Tasks 1..2 are already in the codebase.

Premises this task leans on (spec `## Premissas medidas`): the Gestão suite passes 10 of 10 and `tsc` is clean on the branch; `Resposta<T>` is defined in `packages/api-client/src/profissionais.ts:77`.

## Scope

Spec sections `### Cliente — packages/api-client` and `### Gestão — lib/campanhas.ts`:
- `packages/api-client/src/campanhas.ts`: `baixarImagemCampanha`, leaving `pedir` untouched.
- `packages/api-client/src/index.ts`: export it next to `criarCampanha` and `listarCampanhas`.
- `apps/gestao/lib/campanhas.ts`: `intervaloValido` and `filtrarPorPeriodo`.
- `apps/gestao/test/campanhas-lista.test.ts`: the `filtrarPorPeriodo` cases (end on day `De`, start on day `Até`, one day outside each side, only `De`, only `Até`, neither) and the `intervaloValido` cases from `## Plano de testes`.
- `apps/gestao/test/campanhas.test.ts`: the source test that `index.ts` exports `baixarImagemCampanha` and that the `fetch` goes to `/campanhas/${…}/imagem` with `authorization`.

Does NOT cover: the dialog, `CampanhaWeb`, the hook, the list component, the page, anything in `services/api`.

## Verification

- Commands that must pass, from the worktree root:
  - `node --test apps/gestao/test/*.test.ts`
  - `node apps/gestao/node_modules/typescript/bin/tsc --noEmit -p apps/gestao`
- Acceptance criteria covered: 2 (the period logic), 4 (the client side).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia-lista-campanhas-componente/`, message ending with the trailer `Card: #61` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
