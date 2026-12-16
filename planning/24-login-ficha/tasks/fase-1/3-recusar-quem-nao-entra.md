❌ Status: Not Started

# Task 3: Recusar quem não entra

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/24-login-ficha/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).
- **Phase boundary**: the `<!-- gm:spec-ref -->` comment on card #25.

The code lives in this checkout of `edi2117/health_promotion` — **its own git repository**; run every git command from the repository root. Work happens on `feat/24-login` (already checked out by `/gm-implement`).

This is task 3 of 4. Tasks 1 and 2 are already in the codebase: a valid cidadão and a gestão user can log in, and `GET /v1/eu/cadastro` returns only that citizen's record.

Premises this task leans on, from `## Premissas medidas`:
- A wrong password on the authentication service's `POST /v1/sessoes` returns 401 `{ "mensagem" }`.
- There is still no user table data except what the tests insert. An unknown email is an email with no `usuario` row.

## Scope

The refusal branches of `## Implementation Details` / `### Sessão`: unknown email, wrong password of an active account, `bloqueado`, `convite_pendente`, inactive patient, citizen without a `paciente` row, and the other refusal statuses that same section names (papel outside the valid list, papel that does not match `usuario.tipo`, authentication service unavailable, Redis write failure). Do not change the success path except where a refusal must leave it untouched.

Out of scope: expiry, logout, `PATCH`, photo, cancel, and the gestão list, inactivate, and reactivate routes.

## Verification

- Command that must pass: `node --test services/api/src/cadastro/cadastro.spec.ts`
- Acceptance criteria covered: criterion 2 (`senha errada e e-mail desconhecido`) and criterion 3 (`conta inativa não entra`, including the login half of `cidadão sem ficha`). The inactivate-without-user half of that last case stays on card #27.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from the repository root, message ending with the trailer `Card: #25` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
