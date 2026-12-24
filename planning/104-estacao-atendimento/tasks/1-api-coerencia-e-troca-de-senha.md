❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `services/api/src/auth/guard.ts`, `services/api/src/auth/validar.controller.ts`, `services/api/src/auth/portas.ts`, `services/api/src/auth/autenticacao.ts`, `services/api/src/auth/atendimento-senha.controller.ts`, `services/api/src/app.module.ts`, `services/api/test/clientes-isolamento.test.ts`, `services/api/test/atendimento-senha.test.ts`
Camada: back

# Task 1: API — coerência de papel em validar e PUT /atendimento/senha

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/104-estacao-atendimento/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every command from the root of the worktree this session was started in, never in the main checkout `toda-saude-municipal-ia/`. Work happens on the branch the `implementar` step already checked out there (the feature branch, or a task branch the conductor merges into it).

This is task 1 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. A task 2 corre nesta mesma onda. A task 5 completa a suíte que esta task abre.

Premissas em que esta task se apoia (linhas de `## Premissas medidas`):
- `PUT /atendimento/senha` ainda não existe
- `POST /v1/auth/validar` hoje não confere papel do profissional
- `parPapelPerfilValido` só conhece `admin` e `gestor`
- A autenticação encerra todas as sessões da conta ao gravar senha
- `definirSenhaDefinitiva` não tem timeout hoje

## Scope

- `### API: coerência de papel do profissional` — inteira.
- `### API: PUT /atendimento/senha` — inteira: os passos 1–13, os prazos opcionais em `autenticacao.ts`, `portas.ts` e `guard.ts`, e o registro em `app.module.ts`.
- Conflito conhecido: a branch `feat/99-perfil-header-gestao` (fora da `dev`) mexe em `guard.ts`, `validar.controller.ts`, `portas.ts`, `autenticacao.ts` e `app.module.ts`, e nela `validar` recusa toda situação diferente de `ativo`. Não siga aquela versão: `convite_pendente` precisa continuar passando, senão ninguém chega à primeira senha.
- Em `clientes-isolamento.test.ts`, só a entrada `"PUT /atendimento/senha"` em `EXCECOES`. Ela vem aqui, e não na task 5, porque sem ela a varredura de rotas fica vermelha assim que o controller é registrado.
- Abrir `services/api/test/atendimento-senha.test.ts` com o arranjo do molde (build temporário, banco descartável, portas falsas) e só três casos do `## Plano de testes`: "troca com sucesso em convite_pendente", "resultado incerto" e CA4 com `papeis: ["cidadao"]` → 403. É a prova mínima de que a transação grava e desfaz.

Fora: os demais casos de `atendimento-senha.test.ts` (task 5), `gestao-senha.controller.ts`, `services/autenticacao` e qualquer rota existente além de `validar`.

## Verification

Worktree nova não traz `node_modules`: rode antes `pnpm install --frozen-lockfile` na raiz.

- Commands that must pass:
  - `pnpm --filter @todasaude/api exec tsc -p tsconfig.json --noEmit`
  - `node --test services/api/test/atendimento-senha.test.ts services/api/test/clientes-guard.test.ts services/api/test/clientes-isolamento.test.ts` (na raiz, com o Postgres do compose no ar; as duas últimas levam cerca de 90 s e tinham 23 testes verdes antes desta task)
- Acceptance criteria covered: implementação de CA3 (parte da API) e CA4, com os três casos acima; o resto da prova vem na task 5.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #104`.
