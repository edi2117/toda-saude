❌ Status: Not Started
Onda: 2
Depende de: 1
Toca: `apps/gestao/app/(publico)/page.tsx`, `apps/gestao/app/(publico)/quem-somos/page.tsx`, `apps/gestao/app/administracao/page.tsx`, `apps/gestao/app/page.tsx`

# Task 2: Home, quem somos e o stub

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/1-site-publico/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: on `origin/main`, `apps/gestao/app/page.tsx` lines 6–8 are the H1 `Gestão`, the sentence `Painel, mapa e campanha. Nenhuma rota recebe identificador de cidadão.` and `<Status />`. There is no `app/administracao` and no `app/quem-somos`. The shell of card #39 is not on this branch.

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step). Base is `origin/main` (`cbdc573`).

This is task 2 of 4. Task 1 is already in the code. Tasks 3 and 4 run at the same time in other worktrees and are not here.

## Scope

Spec sections: `### Home`, `### Quem somos`, and the rows for `app/(publico)/page.tsx`, `app/page.tsx` and `app/administracao/page.tsx` in **Neste PR, contra `origin/main`** (`### Contrato com o #39`).

In: the public home at `/`, the quem somos page, moving the current stub to `/administracao` with H1 `Gestão`, and deleting `app/page.tsx`. Both public pages render exports from `textos.ts`. If a literal the spec names is missing there, STOP. Do not add a second copy and do not edit `textos.ts`.

Out: entrar, cadastrar, contato. The H1 `Administração` and `ShellAdministracao` belong to the merge list, not to this PR (that component is not on `origin/main`). Do not edit the shell, `sessao.ts`, `textos.ts`, `layout.tsx`, `globals.css` or the test file.

## Verification

- Commands that must pass: `node --experimental-strip-types --test apps/gestao/test/site-publico.test.ts` and `npx tsc --noEmit -p apps/gestao/tsconfig.json`
- `test -f` on `(publico)/page.tsx`, `(publico)/quem-somos/page.tsx` and `administracao/page.tsx`. `test ! -f apps/gestao/app/page.tsx`.
- Acceptance criteria covered: criterion 1 (the home route) and the quem somos part of criterion 2. `/contato`, `/entrar` and `/cadastrar` are tasks 3 and 4.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #1`.
