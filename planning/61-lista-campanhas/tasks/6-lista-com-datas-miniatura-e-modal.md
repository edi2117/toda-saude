❌ Status: Not Started

# Task 6: Lista com datas, miniatura e modal, e a página

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/61-lista-campanhas/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia-lista-campanhas-componente/` directory of the workspace (`toda_saude/`) — **its own git worktree of the repo**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out).

This is task 6 of 6. Tasks 1..5 are already in the codebase.

Premises this task leans on (spec `## Premissas medidas`): the list component already exists on this branch with search by title, 20 per page and the situation badge; `TableRow` forwards `onClick` and `className` to the `<tr>`; the Gestão suite and `tsc` pass on the branch.

## Scope

Spec sections `### Gestão — components/lista-campanhas.tsx` and `### Gestão — app/cadastros/campanhas/page.tsx`:
- `apps/gestao/components/lista-campanhas.tsx`: props `base`, `token`, `previa`; the `De` and `Até` fields with the invalid-range warning; the `Folder` column as a thumbnail with `Sem folder`; the title button with `data-abrir` and the clickable row that focuses it; the `Dialog` with `CampanhaWeb` and the `Esta campanha não aparece na web.` notice; default columns `["folder", "titulo", "periodo", "situacao", "web"]`.
- `apps/gestao/app/cadastros/campanhas/page.tsx`: pass `base={urlDaApiPublica()}` and `token={sessao.token}`.
- `apps/gestao/test/campanhas.test.ts`: update the existing assertions that this change makes stale and add the source tests of criteria 1, 2, 3 and 5 from `## Plano de testes` (no `className="panel"`, `className="btn` or `<table` on the page; two `type="date"` with `De` and `Até`; the warning text; `useImagensCampanha`; `Sem folder`; the `Dialog` import; the web notice).

Does NOT cover: any change to `services/api`, to the client or to `lib/campanhas.ts` beyond using what tasks 1 to 5 left.

## Verification

- Commands that must pass, from the worktree root:
  - `node --test apps/gestao/test/*.test.ts`
  - `node apps/gestao/node_modules/typescript/bin/tsc --noEmit -p apps/gestao`
  - `node --test services/api/test/campanhas.test.ts` (regression of the API suite, dev stack up)
- Acceptance criteria covered: 1, 2, 3, 5. The modal behavior (Esc, click outside, focus, scroll lock) is Radix's and is checked in dev after the merge, in the spec's `## Verificação pós-deploy` items (a) to (e).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia-lista-campanhas-componente/`, message ending with the trailer `Card: #61` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
