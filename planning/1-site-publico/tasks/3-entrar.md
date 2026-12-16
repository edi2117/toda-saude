✅ Status: Complete
Onda: 2
Depende de: 1
Toca: `apps/gestao/app/(publico)/entrar/page.tsx`

# Task 3: Entrar

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/1-site-publico/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: the prototype login at `documentos/prototipo/site-publico.html` lines 194–201 is a `form` with `method="get"` and a password field; `sessao.ts` on `origin/main` keeps the opaque token of the authentication service in `sessionStorage`. This page does not collect that password and does not touch `sessao.ts`.

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step). Base is `origin/main` (`cbdc573`).

This is task 3 of 4. Task 1 is already in the code. Tasks 2 and 4 run at the same time in other worktrees and are not here.

## Scope

Spec section: `### Entrar`. One Server Component. No `<form>` and no `<input>`. The document title is exported from this page. It renders the copy from `textos.ts`. If that copy is missing, STOP. Do not edit `textos.ts`.

Out: home, quem somos, cadastrar, contato, the merge list (`ShellAdministracao` is not on `origin/main`), and any edit to `textos.ts`, `casca.tsx`, `sessao.ts` or the test file.

## Verification

- Commands that must pass: `node --experimental-strip-types --test apps/gestao/test/site-publico.test.ts` and `npx tsc --noEmit -p apps/gestao/tsconfig.json`
- `test -f apps/gestao/app/(publico)/entrar/page.tsx`
- Acceptance criteria covered: criterion 4.

## Completion Checklist

- [x] Everything in scope implemented per the spec
- [x] Verification command(s) green
- [x] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #1`.
