✅ Status: Complete

# Task 1: Migração e seed do CBO

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/12-criar-profissional-cbo/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas` and `## Emenda 2026-12-07`: `usuario`, `auditoria`, `paciente` and `schema_migracao` already exist from card #24; this migration must not recreate `usuario` or `auditoria`; PostGIS is created by `projetos/arq/init-multiple-dbs.sh` on database `todasaude`; the API module registers only `HealthController`; the CSV has 83 codes and line 33 is `225130`.

The code lives in this repository (`toda-saude-municipal-ia/`), its own git repository. Run every git command from its root. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 1 of 7. Nothing from this feature is in the codebase yet.

## Scope

Spec sections: `### Dados`, the migration paragraphs of `## Migrations & compatibilidade`, and the `select count(*) from cbo` check in `## Verificação pós-deploy`.

In: `services/api/db/001_profissional.sql`, `services/api/src/db/migrate.ts`, `services/api/src/db/pool.ts`, the `pg` dependency, and the bootstrap call in `services/api/src/main.ts`. Seed the 83 CSV rows. A failed CSV read rolls the transaction back and the process does not listen.

Out: HTTP routes, Zod, CBO derivation, Keycloak, screens, and `packages/api-client`.

## Verification

- Command that must pass: `node --experimental-strip-types --test services/api/test/profissionais.test.ts`
- The file asserts `count(*)` from `cbo` is 83 and a second migrate does not duplicate rows, against `127.0.0.1` as the spec's test plan describes.
- Acceptance criteria covered: none of the five yet. This task only makes the catalog countable.

## Completion Checklist

- [x] Everything in scope implemented per the spec
- [x] Verification command green
- [x] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from the repository root, message ending with the trailer `Card: #12` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
