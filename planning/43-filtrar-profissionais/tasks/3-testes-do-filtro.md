❌ Status: Not Started
Onda: 2
Depende de: 1
Toca: `services/api/test/profissionais.test.ts`
Camada: test

# Task 3: Testes do filtro

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/43-filtrar-profissionais/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Before editing, confirm this worktree. Both must be true: `planning/43-filtrar-profissionais/spec.md` exists, and `apps/gestao/app/cadastros/profissionais/page.tsx` contains `TAMANHO_PAGINA`. If either is missing, STOP. Also find `escutarFicha` in `services/api/test/profissionais.test.ts`. It must drop the query string and call `listarProfissionais` with two arguments. The spec cites lines 982–1000 of the tree measured on 14 Dec 2026; on commit `51087a9` the same function sits earlier. Find it by name. If that call is not there, STOP.

Premises this task leans on, from `## Premissas medidas`:
- Professional tests are `node --test` on `services/api/test/profissionais.test.ts`.
- The local database already has other rows. Assert by id, as `### Testes` says.
- `apps/gestao/package.json` has no `test` script. This task does not add a gestão suite.

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step). The list of 20 is already in that branch. If it is not, the stop above fires.

This is task 3 of 3. Task 1 is already in the tree (`listarProfissionais` accepts the search argument and `GET /profissionais` reads `q`). Task 2 may be running in another worktree; it is not a dependency. Do not edit the client or the page.

## Scope

Spec section: `### Testes`.

In: `escutarFicha` forwards `q` on `GET /profissionais`; the cases listed in that section; cleanup with the prefix that section names, using the same deletes the file already uses for `teste-ficha-%`.

Out: production code under `services/api/src`, the client, and the list page. If a case fails because the filter disagrees with `### API`, STOP and hand it back to task 1. Do not change the service to make a case pass. The array cases call `listarProfissionais` with the third argument, as `### Testes` names them. This harness is not the Nest controller. Do not bootstrap Nest to reach `@Query`.

## Verification

- Command that must pass: `node --test services/api/test/profissionais.test.ts` from the repo root `toda-saude-municipal-ia`.
- Keep every case that already exists green. Add the cases in `### Testes`.
- Acceptance criteria covered: criteria 1, 2 and 3, and the data half of criterion 4 (no row when the text matches nobody). The screen sentences of criterion 4 stay in `## Plano de testes` for dev validation.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #43`.
