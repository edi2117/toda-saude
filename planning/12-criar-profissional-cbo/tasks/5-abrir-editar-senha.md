✅ Status: Complete

# Task 5: Abrir, editar, senha e primeiro acesso

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/12-criar-profissional-cbo/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: the realm has no SMTP and no protocol mapper; password change is the Keycloak required action the spec already names, not an email.

The code lives in this repository (`toda-saude-municipal-ia/`), its own git repository. Run every git command from its root. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 5 of 7. Tasks 1 to 4 are already in the codebase.

## Scope

Spec bullets: `GET /profissionais`, `GET /profissionais/:id`, `PATCH /profissionais/:id`, `POST /profissionais/:id/senha-temporaria`, and `GET /eu`. Include the audit rules for edit, password reissue, and the status flip.

Out: screens, PKCE, and `packages/api-client`. Inactivate stays on card #14.

## Verification

- Command that must pass: `node --experimental-strip-types --test services/api/test/profissionais.test.ts`
- Keep earlier cases green. Add: GET by id returns the record and does not return `senhaTemporaria`; PATCH of the name writes an audit row for `nome`; while `UPDATE_PASSWORD` is still required, a new temporary password is returned and `GET /eu` stays `convite_pendente`; with `requiredActions` empty, the row becomes `ativo` and the audit actor is that same user; a further password POST returns 409 `A senha já foi definida.`; role `medicina` gets 403 on GET, PATCH and the password route. Keycloak is faked.
- Acceptance criteria covered: the rest of criteria 1, 2, 3 and 5.

## Completion Checklist

- [x] Everything in scope implemented per the spec
- [x] Verification command green
- [x] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from the repository root, message ending with the trailer `Card: #12` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
