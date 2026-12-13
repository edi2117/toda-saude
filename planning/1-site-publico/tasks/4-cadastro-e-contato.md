❌ Status: Not Started
Onda: 2
Depende de: 1
Toca: `apps/gestao/app/(publico)/cadastrar/page.tsx`, `apps/gestao/app/(publico)/cadastrar/formulario.tsx`, `apps/gestao/app/(publico)/contato/page.tsx`, `apps/gestao/app/(publico)/contato/formulario.tsx`

# Task 4: Cadastro e contato

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/1-site-publico/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: the prototype has no contato view; its cadastro form (`site-publico.html` lines 208 and 228–229) is `method="get"` and includes a password. There is no SMTP in `origin/main`. Nothing from these pages is stored or sent.

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step). Base is `origin/main` (`cbdc573`).

This is task 4 of 4. Task 1 is already in the code. Tasks 2 and 3 run at the same time in other worktrees and are not here.

## Scope

Spec sections: `### Cadastrar` and `### Contato`. Each `page.tsx` is a Server Component that exports the document title and renders the client `formulario.tsx`. No `<form>`, no `required`, no password, no `fetch`, no Server Action. The click shows the honest sentence from `textos.ts` and does not echo what was typed. If that sentence is missing from `textos.ts`, STOP. Do not edit `textos.ts`.

Out: home, quem somos, entrar, the merge list (`ShellAdministracao` is not on `origin/main`), and any edit to `textos.ts`, `casca.tsx`, `sessao.ts` or the test file.

## Verification

- Commands that must pass: `node --experimental-strip-types --test apps/gestao/test/site-publico.test.ts` and `npx tsc --noEmit -p apps/gestao/tsconfig.json`
- `test -f` on the four paths in `Toca`.
- Acceptance criteria covered: criteria 3 and 5, and the `/cadastrar` and `/contato` addresses of criterion 2.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #1`.
