✅ Status: Complete

# Task 7: Entrada do atendimento

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/12-criar-profissional-cbo/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: `apps/atendimento/app/page.tsx` has no professional form and must stay that way; login goes through the authentication service (`POST /v1/sessoes`), not an external login page.

The code lives in this repository (`toda-saude-municipal-ia/`), its own git repository. Run every git command from its root. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 7 of 7. Tasks 1 to 6 are already in the codebase.

## Scope

Spec section: `### Atendimento`.

In: `apps/atendimento/app/entrar/page.tsx` and `NEXT_PUBLIC_AUTENTICACAO_URL` on `apps/atendimento/docker-compose.yml`. The page is a login/password form that calls `POST {NEXT_PUBLIC_AUTENTICACAO_URL}/v1/sessoes`, keeps the token in `sessionStorage`, calls `GET /eu`, then shows the sentence the spec names.

Out: any professional form, and `apps/atendimento/app/page.tsx`.

## Verification

- Commands that must pass: `node --experimental-strip-types --test services/api/test/profissionais.test.ts` and `pnpm --filter @todasaude/atendimento exec tsc --noEmit`
- The API suite stays green. There is no browser test.
- Acceptance criteria covered: the `/entrar` half of criterion 2. The status flip was already proven on `GET /eu`.

## Completion Checklist

- [x] Everything in scope implemented per the spec
- [x] Verification commands green
- [x] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from the repository root, message ending with the trailer `Card: #12` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
