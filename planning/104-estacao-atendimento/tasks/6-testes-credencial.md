❌ Status: Not Started
Onda: 2
Depende de: 2
Toca: `apps/atendimento/test/credencial.test.ts`, `apps/atendimento/app/credencial.ts`, `apps/atendimento/app/sessao.ts`
Camada: test

# Task 6: Testes do app — credencial.ts com rede e storage falsos

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/104-estacao-atendimento/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every command from the root of the worktree this session was started in, never in the main checkout `toda-saude-municipal-ia/`. Work happens on the branch the `implementar` step already checked out there (the feature branch, or a task branch the conductor merges into it).

This is task 6 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. As tasks 3, 4 e 5 correm nesta mesma onda. Os outros testes do app são da task 7.

Premissas em que esta task se apoia (linhas de `## Premissas medidas`):
- `DELETE /v1/sessoes/atual` encerra a sessão …
- `POST {AUTENTICACAO}/v1/sessoes` devolve …

## Scope

- Em `### Testes do app`, o molde; em `## Plano de testes`, o item `credencial.test.ts` inteiro. É aqui que a API e a autenticação fora do ar são simuladas para o app (timeout, erro de rede, 5xx e 401 ambíguo).

Fora: `sessao.test.ts`, `estacao.test.ts` e `telas.test.ts` (task 7), e comportamento novo no app; `credencial.ts` e `sessao.ts` estão no `Toca` só para corrigir defeito que os testes acharem, e as tasks 3 e 4 os leem ao mesmo tempo. Se um caso da spec falhar por defeito do código, não afrouxe o teste: corrija o defeito no código do `Toca`, no mínimo para cumprir a spec e sem mudar assinatura exportada, e relate a correção no resumo. Se for a spec que está errada, siga o protocolo de desvio.

## Verification

Worktree nova não traz `node_modules`: rode antes `pnpm install --frozen-lockfile` na raiz.

- Commands that must pass:
  - `node --test apps/atendimento/test/credencial.test.ts`
  - `pnpm --filter @todasaude/atendimento exec tsc --noEmit` — confere o código, não os testes, que o `tsconfig.json` exclui
- Acceptance criteria covered: CA2, CA3 e CA5, na parte de sessão, revogação e troca de senha do app.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #104`.
