❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `packages/api-client/src/profissionais.ts`, `apps/gestao/app/cadastros/profissionais/page.tsx`
Camada: front

# Task 2: Busca na lista

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/43-filtrar-profissionais/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Before editing, confirm this worktree. Both must be true: `planning/43-filtrar-profissionais/spec.md` exists, and `apps/gestao/app/cadastros/profissionais/page.tsx` contains `TAMANHO_PAGINA`. If either is missing, STOP. Commit `51087a9` has no paginated list. Do not rebuild that page. This card does not implement pagination.

Premises this task leans on, from `## Premissas medidas`:
- Once the stop above passes, the list pages 20 rows, has no search field, and the horizontal scroll is the table `div`, outside the footer (`page.tsx` lines 14–15, 28–29, 80–82, 124–129 of the tree that contains `TAMANHO_PAGINA`).
- `ResumoProfissional` has no `cpf`, and `listarProfissionais` takes base and token only (`packages/api-client/src/profissionais.ts` lines 3–16 and 112–114). Those lines already match commit `51087a9`.
- The Papel column prints `ficha.papel` as stored. The four words are in `services/api/src/profissionais/cbo.ts` lines 1–22. Do not edit that file.
- `apps/gestao/package.json` has no `test` script.

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step). The list of 20 is already in that branch. If it is not, the stop above fires.

This is task 2 of 3. Nothing in `Depende de:`. Task 1 of this wave changes the Nest service in another worktree. This task does not import that service. The page calls `listarProfissionais` from the client, which this task changes. The query string is specified in `### API`; do not wait for task 1's files and do not edit them.

## Scope

Spec sections: the client paragraph of `### API` (the one that begins `O cliente listarProfissionais`) and all of `### Tela`.

In: the optional third argument and `?q=` on the client; the search form on the list page; page size 20 counted on the array the last successful request returned.

Out: the Nest controller and service (task 1); `services/api/test/profissionais.test.ts` (task 3); the ficha, the invite, inactivation, and the patient list. Do not add a file. Do not add `cpf` to `ResumoProfissional`. Do not edit `packages/api-client/src/index.ts`: the list page already imports `ResumoProfissional` from the package entry, and that entry does not re-export it. That gap is outside this card. Do not put the search text on the page URL.

## Verification

- Gate: from the repo root, `apps/gestao/node_modules/typescript/bin/tsc -p apps/gestao --noEmit --pretty false --incremental false`. Do not run `node --test services/api/test/profissionais.test.ts` here. Task 1 runs that suite in parallel, on the same local Postgres.
- Measured 14 Dec 2026, before this task, that command exits 2 and prints only these three diagnostics: `app/cadastros/profissionais/[id]/page.tsx(175,27)` TS2322; `app/cadastros/profissionais/novo/page.tsx(90,27)` TS2322; `app/cadastros/profissionais/page.tsx(5,36)` TS2724 (`ResumoProfissional` is not re-exported from the package entry). The gate is green when the diagnostic set is still exactly those three. A new diagnostic fails the task. Do not edit `[id]/page.tsx`, `novo/page.tsx`, or `packages/api-client/src/index.ts` to make the command exit 0.
- The screen checks live in `## Plano de testes` (the "Na validação em dev" sentences). Implement so those sentences are true. They are run in dev validation.
- Acceptance criteria covered: the screen half of criteria 1, 2 and 4. The API half is tasks 1 and 3.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #43`.
