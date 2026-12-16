✅ Status: Complete

# Task 1: Tabelas do cadastro

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/24-login-ficha/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).
- **Phase boundary**: the `<!-- gm:spec-ref -->` comment on card #25. This phase is login only. Do not start edit, photo, cancel, list, inactivate, or reactivate.

The code lives in this checkout of `edi2117/health_promotion` — **its own git repository**; run every git command from the repository root. Work happens on the feature branch named in the spec's `## Execution` for fase 1, `feat/24-login` (already checked out by `/gm-implement`).

This is task 1 of 4. Nothing from this feature is in the codebase yet. The API only has `GET /health`.

Premises this task leans on, from `## Premissas medidas`:
- Base branch is `main`. There is no `dev` branch.
- The `todasaude` database has no `usuario`, `paciente`, or `auditoria` table. `psql \dt` lists only `spatial_ref_sys`.

## Scope

`## Migrations & compatibilidade` and `## Rollback`, and the boot hook in `## File Change Summary`: `services/api/migrations/001_cadastro_acesso.sql` and `services/api/src/db/migrar.ts`, called from `services/api/src/main.ts`.

The test file `services/api/src/cadastro/cadastro.spec.ts` starts here with only the database half of the plan's setup: insert `usuario` and `paciente`, then read the rows back. Do not create an account in the authentication service in this task. Do not add `/v1/sessao` or any screen.

Out of scope: every route, cookie, Redis session, login screen, and the authentication-service half of the setup. Those belong to tasks 2–4. Edit, photo, cancel, and gestão list/inactivate/reactivate belong to later phases.

## Verification

- Command that must pass: `node --test services/api/src/cadastro/cadastro.spec.ts`
- Acceptance criteria covered: none of the numbered criteria yet. This task proves the setup the plan of tests uses to insert and read `usuario` and `paciente`.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from the repository root, message ending with the trailer `Card: #25` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
