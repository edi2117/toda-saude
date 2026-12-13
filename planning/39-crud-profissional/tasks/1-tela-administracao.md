✅ Status: Complete
Onda: 1
Depende de: —
Toca: `apps/gestao/app/textos.ts`, `apps/gestao/app/page.tsx`, `apps/gestao/app/layout.tsx`, `apps/gestao/app/globals.css`, `apps/gestao/test/administracao.test.ts`, `apps/gestao/tsconfig.json`, `apps/gestao/app/cadastros/pacientes/`, `apps/gestao/app/cadastros/campanhas/`, `apps/gestao/app/cadastros/protocolos/`, `apps/gestao/app/cadastros/unidades/`
Camada: front

# Task 1: Tela de administração

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/39-crud-profissional/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: em 13 dez 2026, `apps/gestao/app/page.tsx` linha 6 é `<h1>Gestão</h1>` e a linha 7 é a frase do painel; `apps/gestao/app/layout.tsx` linha 2 é `title: "Toda Saúde — Gestão"`; `apps/gestao/package.json` só declara o script `dev`. Visual contract: `planning/39-crud-profissional/layout.html` and `prints/administracao-home.png`.

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step). Base is `origin/main` (`cbdc573`), not `feat/12-criar-profissional-cbo`.

This is task 1 of 2. No prior task. Task 2 runs in a later wave and is not in this worktree.

## Scope

Spec sections: `### Administração` and the administration parts of `### Layout aprovado em 13 dez 2026` (menu, home, title, tipografia base and `.btn` in `globals.css`).

In: rename visible Gestão → Administração via `textos.ts`; home and document title; one lateral menu from `layout.html` inside `layout.tsx`, replacing the 640px wrapper, so lista, novo and edição inherit the same shell; `page.tsx` renders only the home body; Lista/Novo links for Profissional to the existing `/cadastros/profissionais` routes; placeholder Lista/Novo pages for Pacientes, Campanhas, Protocolos and Unidades with the waiting copy from `layout.html`; `administracao.test.ts`.

Out: profissional form fields, list columns/badges, API, migration, contracts, `packages/api-client`, and any ficha for pacientes/campanhas/protocolos/unidades. Do not rename `apps/gestao` or the `gestao` role.

## Verification

- Command that must pass: `node --experimental-strip-types --test apps/gestao/test/administracao.test.ts`
- Acceptance criteria covered: plano de testes item `a home se chama Administração` (`tituloHome`, `fraseHome`, `tituloDocumento`). Menu has no browser test; visual contract is `prints/administracao-home.png`.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #39`.
