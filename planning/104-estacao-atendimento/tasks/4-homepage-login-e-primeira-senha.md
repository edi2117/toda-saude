❌ Status: Not Started
Onda: 2
Depende de: 1, 2
Toca: `apps/atendimento/app/page.tsx`, `apps/atendimento/app/status.tsx`, `apps/atendimento/app/entrar/`, `apps/gestao/app/cadastros/profissionais/novo/page.tsx`, `apps/gestao/test/clientes.test.ts`
Camada: front

# Task 4: Atendimento — homepage, login e primeira senha

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/104-estacao-atendimento/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every command from the root of the worktree this session was started in, never in the main checkout `toda-saude-municipal-ia/`. Work happens on the branch the `implementar` step already checked out there (the feature branch, or a task branch the conductor merges into it).

This is task 4 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. As tasks 3, 5 e 6 correm nesta mesma onda. `/estacao`, para onde o login manda, é da task 3.

Premissas em que esta task se apoia (linhas de `## Premissas medidas`):
- O app de atendimento hoje é esqueleto
- `POST {AUTENTICACAO}/v1/sessoes` devolve …
- `DELETE /v1/sessoes/atual` encerra a sessão …
- Cadastro de profissional pela gestão cria `usuario` com `perfil = 'profissional'` e `situacao = 'convite_pendente'`

## Scope

- Em `### App: telas`, os blocos de `app/page.tsx`, `app/entrar/page.tsx` e `app/entrar/primeira-senha/page.tsx`.
- Remover `app/status.tsx`, junto da reescrita de `page.tsx`, que é quem o importa.
- Em `## File Change Summary`, as duas linhas de `apps/gestao`: a frase da tela da senha temporária e as asserções de `clientes.test.ts:119-122`, que travam a frase antiga. As duas mudam juntas para a suíte da gestão não ficar vermelha.

Fora: `textos.ts`, `globals.css`, `sessao.ts` e `credencial.ts` (task 2: use, não edite), `app/estacao/` (task 3), qualquer rota ou link `/esqueci-senha` (#40) e o resto de `apps/gestao`.

## Verification

Worktree nova não traz `node_modules`: rode antes `pnpm install --frozen-lockfile` na raiz.

- Commands that must pass:
  - `pnpm --filter @todasaude/atendimento exec tsc --noEmit`
  - `pnpm --filter @todasaude/gestao exec tsc --noEmit`
  - `NEXT_TELEMETRY_DISABLED=1 pnpm --filter @todasaude/atendimento exec next build` — a lista de rotas inclui `/`, `/entrar` e `/entrar/primeira-senha`
  - `node --test apps/gestao/test/clientes.test.ts` (17 testes verdes antes desta task)
  - `! grep -rn 'esqueci-senha' apps/atendimento/app` e `! grep -nE 'revogar|esquecerSessao' apps/atendimento/app/page.tsx`
- Acceptance criteria covered: implementação de CA1, CA2 e CA3 (parte do app), com o último item de CA3 (frase da gestão) provado aqui; o resto é provado nas tasks 6 e 7 e no QA.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #104`.
