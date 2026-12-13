❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `apps/gestao/app/layout.tsx`, `apps/gestao/app/globals.css`, `apps/gestao/app/cadastros/layout.tsx`, `apps/gestao/app/(publico)/layout.tsx`, `apps/gestao/app/(publico)/casca.tsx`, `apps/gestao/app/(publico)/textos.ts`, `apps/gestao/test/site-publico.test.ts`

# Task 1: Casca, textos e teste

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/1-site-publico/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: there is no `dev` branch; `origin/main` is `cbdc573`; `apps/gestao/app/layout.tsx` on that commit wraps every page in a 640px div and sets the title `Toda Saúde — Gestão`; `apps/gestao` has no `globals.css` and no public routes; `apps/gestao/package.json` has only the `dev` script; there is no e2e suite. The `ShellAdministracao` on the working tree belongs to `feat/39-crud-profissional` and is not on `origin/main`. This branch is cut from `origin/main`.

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step). Base is `origin/main` (`cbdc573`).

This is task 1 of 4. No prior task. Tasks 2, 3 and 4 run in the next wave, in other worktrees, and are not here.

## Scope

Spec sections: `### Grupos de rota` (root layout, `globals.css`, `(publico)/layout.tsx`, `casca.tsx`, `textos.ts` only), `### Casca`, the row `app/cadastros/layout.tsx` of **Neste PR, contra `origin/main`** in `### Contrato com o #39`, `## Plano de testes`, `## Coding Standards`. The literal strings named under `### Home`, `### Quem somos`, `### Entrar`, `### Cadastrar` and `### Contato` are written here, into `textos.ts`. The pages that render them are later tasks.

In: the minimal root layout, `globals.css` written from the spec (there is no `globals.css` on `origin/main`; do not copy the file on the `feat/39` working tree), the 640px wrapper and title on `app/cadastros/layout.tsx`, the public shell, every named export of `textos.ts` (`home`, `quemSomos`, `nav`, `entrar`, `cadastro`, `contato`) with every literal those sections name, and `apps/gestao/test/site-publico.test.ts` exactly as `## Plano de testes` describes.

Out: the page files for home, quem somos, entrar, cadastrar and contato, `app/administracao/page.tsx`, and deleting `app/page.tsx` — tasks 2, 3 and 4. The merge list under **Depois que as duas branches se encontram** is not this PR: `ShellAdministracao` does not exist on `origin/main`. Do not edit `sessao.ts`, `apps/gestao/app/textos.ts`, the API, or anything under `cadastros/profissionais/`.

## Verification

- Commands that must pass: `node --experimental-strip-types --test apps/gestao/test/site-publico.test.ts` and `npx tsc --noEmit -p apps/gestao/tsconfig.json`
- The files in `Toca` exist (`test -f` on each). `apps/gestao/app/page.tsx` still exists: this task does not delete it.
- Acceptance criteria covered: the `textos.ts` cases of criteria 1, 2, 3, 4 and 5 in `## Plano de testes`. The routes themselves are later tasks.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #1`.
