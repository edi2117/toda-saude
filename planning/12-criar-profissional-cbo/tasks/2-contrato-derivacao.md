✅ Status: Complete

# Task 2: Contrato e derivação

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/12-criar-profissional-cbo/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: the CSV has 83 codes, all of them derive a role, and line 33 is `225130,MÉDICO DE FAMÍLIA E COMUNIDADE`.

The code lives in this repository (`toda-saude-municipal-ia/`), its own git repository. Run every git command from its root. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 2 of 7. Task 1 is already in the codebase.

## Scope

Spec sections: `### Derivação` and `### Contrato`.

In: `packages/contracts/src/profissional.ts`, the re-export in `packages/contracts/src/index.ts`, and `services/api/src/profissionais/cbo.ts`. Keep `servicosCompartilhados`.

Out: routes, the authentication service, screens, and the migration files from task 1.

## Verification

- Command that must pass: `node --experimental-strip-types --test services/api/test/profissionais.test.ts`
- Keep the task 1 cases green. Add: empty name rejected; `medico` and `22513` rejected with `CBO fora do catálogo.`; `derivarCbo("225130")` is medicina and CRM; `derivarCbo("000000")` is null.
- Acceptance criteria covered: the pure half of criterion 4. Persistence is task 4.

## Completion Checklist

- [x] Everything in scope implemented per the spec
- [x] Verification command green
- [x] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from the repository root, message ending with the trailer `Card: #12` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
