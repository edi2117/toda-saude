❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `packages/contracts/src/campanha.ts`, `packages/contracts/src/profissional.ts`, `packages/contracts/src/index.ts`, `services/api/db/004_campanha.sql`, `services/api/src/db/migrate.ts`
Camada: back

# Task 1: Contrato da campanha e migration 004

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/44-cadastrar-campanha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premisses this task leans on, from `## Premissas medidas`: `services/api/src/db/migrate.ts` already has `registrada` (`:54`, not exported), `aplicarArquivo` (`:59`), `VERSAO_FICHA` (`:5`), `caminhoDaFicha` (`:9`) and a second block in `migrar` (`:100`); `services/api/db/` has `001_profissional.sql` and `002_profissional_ficha.sql`; the local database has `001_cadastro_acesso.sql`, `001_profissional.sql` and `002_profissional_ficha.sql` registered; `packages/contracts/src/profissional.ts:33-42` has the private `texto()` helper; the `feat/39` spec reserves `003_profissional_foto.sql`, so this migration is `004`.

The code lives in the repository of the spec's `## Execution` (`toda-saude-municipal-ia/`). Run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 1 of 7. Nothing from this feature is in the codebase yet; the other tasks of this wave (`2`, `3`) run in parallel worktrees and are not here.

## Scope

Spec sections: `### Contrato`, `### Migração`, and the migration part of `## Migrations & compatibilidade`.

In: the zod schema `corpoCampanha` with the messages the spec fixes, the `export` on `texto`, the re-export in `packages/contracts/src/index.ts`, the SQL `services/api/db/004_campanha.sql`, and `migrate.ts` gaining `aplicarSePendente` (advisory lock, re-check inside the transaction) and the loop over pending `*.sql` of the migration directory, with `registrada` exported. `aplicarArquivo`, `VERSAO_FICHA` and `caminhoDaFicha` leave, and the `002_profissional_ficha.sql` goes through the loop.

Out: HTTP routes, S3, the screens, the API client. Do not create `schema_migracao`, do not touch `services/api/migrations/`, do not rename `001_profissional.sql`.

## Verification

- Commands that must pass:
  - `node --experimental-strip-types --test services/api/test/profissionais.test.ts` — it calls `migrar` on the local database; a second run must not duplicate CBO rows nor re-apply `001` or `002`.
  - `pnpm --filter @todasaude/api exec tsc --noEmit`
- If the SQL needs a fix after it was already applied, the local shared Postgres keeps `004_campanha.sql` registered and `migrar` will not re-run it: run `drop table campanha; delete from schema_migracao where nome = '004_campanha.sql';` before repeating the test. Confirm the table exists with `select to_regclass('campanha');`. Before dropping, confirm that no other worktree is using it (`select count(*) from campanha;` must be 0 and the table must have been created by your own run).
- Acceptance criteria covered: none of the four directly. This task makes the contract importable and the table creatable.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #44`.
