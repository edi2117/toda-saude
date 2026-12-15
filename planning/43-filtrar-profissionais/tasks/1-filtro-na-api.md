✅ Status: Complete
Onda: 1
Depende de: —
Toca: `services/api/src/profissionais/profissionais.controller.ts`, `services/api/src/profissionais/profissionais.service.ts`
Camada: back

# Task 1: Filtro na API

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/43-filtrar-profissionais/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Before editing, confirm this worktree. Both must be true: `planning/43-filtrar-profissionais/spec.md` exists, and `apps/gestao/app/cadastros/profissionais/page.tsx` contains `TAMANHO_PAGINA`. If either is missing, STOP. Commit `51087a9` has no paginated list. Do not add pagination on this card, and do not start from that page.

Premises this task leans on, from `## Premissas medidas` (the `RESUMO` line was corrected in planning):
- `GET /profissionais` does not read a query (`profissionais.controller.ts` lines 40–42).
- `RESUMO` does not select `cpf`, including at commit `51087a9` lines 88–93. Blob line 99 is `FICHA`, which selects `p.cpf` on purpose. Do not put `cpf` into `RESUMO`.
- Local Postgres 16.9 has no `unaccent`. Folding accents is the `normalize` + `lower` + `translate` already written in `### API`. Do not install an extension.

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step). The list of 20 is already in that branch. If it is not, the stop above fires.

This is task 1 of 3. Nothing in `Depende de:`. Task 2 of this wave edits the client and the list page in another worktree. Those files are not here. This task does not import them.

## Scope

Spec section: `### API`, except the paragraph that begins `O cliente listarProfissionais` (task 2).

In: the third argument on `listarProfissionais`, auth before the type check, both filters, and `GET /profissionais` passing `q` through unchanged.

Out: `packages/api-client`, `apps/gestao`, and `services/api/test/profissionais.test.ts`. Task 3 is what forwards `q` in the harness. Do not add a logger, interceptor, middleware, migration, or audit write. A call that omits the third argument is the "ausente" case in `### API`: the harness still calls `listarProfissionais` with two arguments until task 3, and that call keeps returning the full collection.

## Verification

- Command that must pass: `node --test services/api/test/profissionais.test.ts` from the repo root `toda-saude-municipal-ia`.
- The cases in `### Testes` belong to task 3. This command is the suite that already exists. It stays green, including every current two-argument `listarProfissionais` call.
- Acceptance criteria covered: the API behavior of criteria 1, 2 and 3. The cases that prove them land in task 3. The empty-list sentences of criterion 4 are the screen (task 2).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #43`.
