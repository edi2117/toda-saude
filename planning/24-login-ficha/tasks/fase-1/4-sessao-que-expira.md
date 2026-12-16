❌ Status: Not Started

# Task 4: Sessão que expira

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/24-login-ficha/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).
- **Phase boundary**: the `<!-- gm:spec-ref -->` comment on card #25. This is the last task of the phase.

The code lives in this checkout of `edi2117/health_promotion` — **its own git repository**; run every git command from the repository root. Work happens on `feat/24-login` (already checked out by `/gm-implement`).

This is task 4 of 4. Tasks 1–3 are already in the codebase: login succeeds, refusals return the specified status, and the read of the record is scoped to the session.

Premises this task leans on, from `## Premissas medidas`:
- The authentication service's login response carries `expiraEm` (an 8-hour session) and no refresh token; this feature adds no refresh flow.
- Redis is the session store and answers `PONG`.

## Scope

The expiry and logout parts of `## Implementation Details` / `### Sessão`: TTL and cookie `Max-Age` equal to the seconds until `expiraEm`, no token in the login body or headers, `DELETE /v1/sessao` including the no-cookie response, and a session that no longer opens the record after it expires.

Out of scope: `PATCH`, photo, cancel, list, inactivate, and reactivate. Do not add a refresh flow.

## Verification

- Command that must pass: `node --test services/api/src/cadastro/cadastro.spec.ts`
- Acceptance criteria covered: criterion 11 (`sessão expira`).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from the repository root, message ending with the trailer `Card: #25` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
