❌ Status: Not Started
Onda: 3
Depende de: 1, 2, 4
Toca: `services/api/test/campanhas.test.ts`
Camada: test

# Task 6: Testes da API da campanha

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/44-cadastrar-campanha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premisses this task leans on, from `## Premissas medidas`: `profissionais.test.ts:41-67` calls `migrar` against the local database; the local Postgres has `auditoria` and `campanha` does not exist yet; the runner is `node --experimental-strip-types --test`; the MinIO is never required by the tests; `schema_migracao`, `usuario` and `auditoria` come from card #24 and the test only passes in a database that already has them.

The code lives in the repository of the spec's `## Execution` (`toda-saude-municipal-ia/`). Run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 6 of 7. Tasks `1`, `2` and `4` are already in the code; task `5` (screens) runs in another worktree at the same time, on the other layer, and does not touch the API. This task is where criteria 1–3 are proven on the server side.

## Scope

Spec section: `## Plano de testes`, the API block — every listed case, the fake `PortasArquivo`, the Nest server used by the three HTTP cases, and the cleanup by `ficha_id`/id.

In: `services/api/test/campanhas.test.ts` only.

Out: the screens, the API source, the client, the migration. Do not delete `auditoria` rows by `ficha = 'campanha'` without the ids this test created. Do not require the real MinIO.

## Verification

- Command that must pass: `node --experimental-strip-types --test services/api/test/campanhas.test.ts`
- The test starts by checking `schema_migracao` and `usuario`; if they are missing it fails with one line naming card #24 as the environment prerequisite (debt 5 of the spec), instead of failing on a random insert.
- Acceptance criteria covered: 1, 2 and 3 (API side), plus the adapter prefix guard and `migrar duas vezes não reaplica o 001`.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #44`.
