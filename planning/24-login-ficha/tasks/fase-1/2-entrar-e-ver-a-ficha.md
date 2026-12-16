✅ Status: Complete

# Task 2: Entrar e ver a própria ficha

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/24-login-ficha/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).
- **Phase boundary**: the `<!-- gm:spec-ref -->` comment on card #25. `GET /v1/eu/cadastro` in this phase is read-only. `PATCH`, photo, and cancel stay out.

The code lives in this checkout of `edi2117/health_promotion` — **its own git repository**; run every git command from the repository root. Work happens on `feat/24-login` (already checked out by `/gm-implement`).

This is task 2 of 4. Task 1 is already in the codebase: the tables exist and the test file can insert and read `usuario` and `paciente`.

Premises this task leans on, from `## Premissas medidas`:
- The authentication service's `POST /v1/sessoes` returns `expiraEm` (8 hours), a single `papel`, and an opaque `token`, and accepts the email as `login`.
- Redis answers `PONG`.
- There is no login screen. CORS in `services/api/src/main.ts` lists ports 3011, 3012, and 3013 and does not send credentials.
- `AUTENTICACAO_URL` defaults to `http://autenticacao:4020` in the adapter `services/api/src/auth/autenticacao.ts`.

## Scope

The success path of `## Implementation Details` / `### Sessão` for `cidadao` and for `gestao` without a `paciente` row, the read-only `GET /v1/eu/cadastro` in `### Ficha da própria pessoa`, CORS with credentials, the Zod body in `packages/contracts`, `packages/api-client` fetch with credentials, and the two login screens named in `## File Change Summary`.

Complete the plan's setup: create the account with `POST /v1/contas` on the authentication service (header `x-chave-interna`), then insert `usuario` and `paciente`. Do not build the refusal branches beyond what the success path needs to compile; task 3 owns them. Do not build expiry or logout; task 4 owns them.

Out of scope: `PATCH`, photo, cancel, `GET /v1/gestao/pacientes`, inactivate, and reactivate.

## Verification

- Command that must pass: `node --test services/api/src/cadastro/cadastro.spec.ts`
- Acceptance criteria covered: criterion 1 (`entra e vê só a própria ficha`). Also the login sentence of `gestão lista só o cadastro`: an `administrador` with no `paciente` row receives `{ "papel": "gestao" }`. The list assertion of that case stays on card #27.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from the repository root, message ending with the trailer `Card: #25` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
