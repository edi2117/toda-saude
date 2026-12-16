✅ Status: Complete

# Task 6: Telas da gestão

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/12-criar-profissional-cbo/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: `apps/gestao/app/page.tsx` has no professional form; the gestão app has its own login form that calls the authentication service and keeps the opaque token in `sessionStorage`.

The code lives in this repository (`toda-saude-municipal-ia/`), its own git repository. Run every git command from its root. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 6 of 7. Tasks 1 to 5 are already in the codebase.

## Scope

Spec section: `### Gestão` and `### Cliente HTTP`.

In: the pages under `apps/gestao/app/cadastros/profissionais/`, `packages/api-client/src/profissionais.ts`, and `NEXT_PUBLIC_AUTENTICACAO_URL` on `apps/gestao/docker-compose.yml`. The temporary password stays in React state only.

Out: `apps/atendimento`, and any change to the API routes.

## Verification

- Commands that must pass: `node --experimental-strip-types --test services/api/test/profissionais.test.ts` and `pnpm --filter @todasaude/gestao exec tsc --noEmit`
- The API suite stays green. There is no browser test; the spec says so.
- Acceptance criteria covered: the gestão screen of criteria 1 and 3. The rules themselves were already proven on the API.

## Completion Checklist

- [x] Everything in scope implemented per the spec
- [x] Verification commands green
- [x] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from the repository root, message ending with the trailer `Card: #12` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
