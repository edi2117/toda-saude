❌ Status: Not Started
Onda: 2
Depende de: 1
Toca: `services/api/test/atendimento-senha.test.ts`, `services/api/src/auth/`
Camada: test

# Task 5: Testes da API — PUT /atendimento/senha, validar e prazos

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/104-estacao-atendimento/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every command from the root of the worktree this session was started in, never in the main checkout `toda-saude-municipal-ia/`. Work happens on the branch the `implementar` step already checked out there (the feature branch, or a task branch the conductor merges into it).

This is task 5 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. As tasks 3, 4 e 6 correm nesta mesma onda.

Premissas em que esta task se apoia (linhas de `## Premissas medidas`):
- `PUT /atendimento/senha` ainda não existe (a task 1 o criou)
- A autenticação encerra todas as sessões da conta ao gravar senha
- O teste atual de validar com profissional segue verde com a regra nova

## Scope

- Em `## Plano de testes`, completar o bloco "API — `services/api/test/atendimento-senha.test.ts`": cada caso de CA3 e CA4, a conferência do registro do controller e o item "Timeout" (varredura de fonte e `fetch` falso, que é onde a autenticação lenta é simulada). A task 1 já deixou o arranjo e três casos no arquivo.
- Um caso a mais, que protege CA2: `ValidarController` com `perfil = 'profissional'`, `situacao = 'convite_pendente'`, papel clínico e `UPDATE_PASSWORD` pendente → 200 com `situacao: "convite_pendente"` e `acoesRequeridas: ["UPDATE_PASSWORD"]`. A branch do #99 inverte essa regra, e hoje nenhum teste a trava.

Fora: comportamento novo em `services/api/src`; `services/api/src/auth/` está no `Toca` só para corrigir defeito que os testes acharem. Se um caso da spec falhar por defeito do código, não afrouxe o teste: corrija o defeito no código do `Toca`, no mínimo para cumprir a spec e sem mudar assinatura exportada, e relate a correção no resumo. Se for a spec que está errada, siga o protocolo de desvio.

## Verification

Worktree nova não traz `node_modules`: rode antes `pnpm install --frozen-lockfile` na raiz.

- Commands that must pass:
  - `node --test services/api/test/atendimento-senha.test.ts services/api/test/clientes-guard.test.ts services/api/test/clientes-isolamento.test.ts` (na raiz, com o Postgres do compose no ar)
  - `pnpm --filter @todasaude/api exec tsc -p tsconfig.json --noEmit` — confere o código, não os testes, que o `tsconfig.json` exclui
- Acceptance criteria covered: CA3 (API) e CA4.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #104`.
