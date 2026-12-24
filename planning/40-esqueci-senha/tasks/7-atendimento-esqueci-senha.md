❌ Status: Not Started
Onda: 6
Depende de: 2, 6
Toca: `apps/atendimento/app/textos.ts`, `apps/atendimento/app/page.tsx`, `apps/atendimento/app/entrar/page.tsx`, `apps/atendimento/app/esqueci-senha/page.tsx`, `apps/atendimento/test/telas.test.ts`, `apps/gestao/app/cadastros/profissionais/novo/page.tsx`, `apps/gestao/test/clientes.test.ts`
Camada: front

# Task 7: Atendimento — tela /esqueci-senha e links na entrada

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/40-esqueci-senha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (`feat/40-esqueci-senha-dev`), already checked out by the `implementar` step.

This is task 7 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. É a última. O #104 já está na branch, trazido pela task 6.

Premissas em que esta task se apoia (`## Premissas medidas` da spec e medição do planejamento em 24 dez 2026):
- `textos.ts`, `globals.css`, `/entrar` e `test/telas.test.ts` do atendimento são do #104. Vale o que estiver na branch, inclusive nomes de arquivos e classes.
- O #104 proíbe `esqueci-senha` em `apps/atendimento/app/` por teste; essa asserção vira a do link.

Sem `node_modules` na worktree, rode `pnpm install --frozen-lockfile` na raiz antes de tudo.

## Scope

Seção da spec: `### Atendimento (sobre o que o #104 entregar)` e o parágrafo final de `### Gestão`, sobre a frase de `novo/page.tsx`.

- Textos, links em `/` e `/entrar`, e a tela `/esqueci-senha`.
- Em `telas.test.ts`, os casos de **Telas** do `## Plano de testes` que são do atendimento, incluindo as falhas da tela com a API lenta ou fora do ar: `AbortSignal.timeout(15_000)` e `erroServico`.
- `novo/page.tsx` e `apps/gestao/test/clientes.test.ts` só mudam se o #104 tiver chegado sem a troca da frase. Se ela já veio, não toque neles.

Se o #104 não trouxe `textos.ts` nem a casca de `/entrar`, a dependência não foi cumprida: pare.

Fora: login, primeira senha e estação, que são do #104; qualquer rota da API.

## Verification

- Commands that must pass, a partir da raiz:
  - `node --test apps/atendimento/test/*.test.ts apps/gestao/test/*.test.ts`
  - `apps/atendimento/node_modules/typescript/bin/tsc -p apps/atendimento --noEmit --pretty false --incremental false`
  - `apps/gestao/node_modules/typescript/bin/tsc -p apps/gestao --noEmit --pretty false --incremental false`
- Acceptance criteria covered: C1, na parte da tela, e o caminho completo de C3, que o QA percorre pela Verificação pós-deploy.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #40`.
