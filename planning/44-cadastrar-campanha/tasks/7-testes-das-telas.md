✅ Status: Complete
Onda: 4
Depende de: 5
Toca: `apps/gestao/test/campanhas.test.ts`
Camada: test

# Task 7: Testes das telas e do aviso

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/44-cadastrar-campanha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premisses this task leans on, from `## Premissas medidas`: `apps/gestao/test/` has two source-reading tests (`site-publico.test.ts`, `administracao.test.ts`) with `// @ts-nocheck` on the first line and the `node --experimental-strip-types --test` runner; `sessao.ts` has no `REDIRECT`, no `ENTRADAS` and no `code` exchange: it only stores, reads and forgets the token.

The code lives in the repository of the spec's `## Execution` (`toda-saude-municipal-ia/`). Run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 7 of 7. Tasks `5` (screens) and `6` (API tests) are already in the code; nothing else runs at the same time. This task is where criteria 1, 3 and 4 are proven on the screen side, and where criterion 2's messages are checked.

## Scope

Spec section: `## Plano de testes`, the screen block — the source assertions for the success toast, the `router.push`, the absence of `window.location.assign`, the aviso's position and 5000 ms, the disabled button ordering, the list texts and date format, the `até 5 MB` legend, and that `sessao.ts` has no `ENTRADAS` or `REDIRECT`.

In: `apps/gestao/test/campanhas.test.ts` only.

Out: the screens, the aviso module, the client, the API, the API tests. Do not install a test framework: the runner is `node:test` over source text.

## Verification

- Commands that must pass:
  - `node --experimental-strip-types --test apps/gestao/test/campanhas.test.ts`
  - `pnpm --filter @todasaude/gestao exec tsc --noEmit`
- Acceptance criteria covered: 1, 3 and 4 (screen side) and 2 (messages present in the form and list).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #44`.
