✅ Status: Complete

# Task 4: Criar profissional

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/12-criar-profissional-cbo/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: there is no professional table until task 1's migration; the project has no SMTP, so the password is not emailed; the authentication service creates the account with `temporaria: true`.

The code lives in this repository (`toda-saude-municipal-ia/`), its own git repository. Run every git command from its root. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 4 of 7. Tasks 1 to 3 are already in the codebase.

## Scope

Spec section: the `POST /profissionais` bullet in `### API`, including account-before-database (authentication service first), the 16-character temporary password, audit only after commit, and the 502 cleanup. Also criteria 1 (create only), 4 (persisted row) and 5 (POST).

In: `POST /profissionais` and the service code that creates the user and the professional row.

Out: list, get by id, PATCH, `POST /profissionais/:id/senha-temporaria`, `GET /eu`, and screens.

## Verification

- Command that must pass: `node --experimental-strip-types --test services/api/test/profissionais.test.ts`
- Keep earlier cases green. Add: 201 with `convite_pendente` and `senhaTemporaria`; the account `login` sent to the authentication service equals the lower-cased email; a second POST with the same email in capitals returns 409 `E-mail já cadastrado como profissional.`; council number ` 12345` then `12345` returns 409 `Número de conselho já cadastrado.`; body `papel: "apoio"` with CBO `225130` stores medicina and CRM. `PortasAutenticacao` is faked.
- Acceptance criteria covered: create half of criterion 1, persistence half of criterion 4, POST half of criterion 5.

## Completion Checklist

- [x] Everything in scope implemented per the spec
- [x] Verification command green
- [x] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from the repository root, message ending with the trailer `Card: #12` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
