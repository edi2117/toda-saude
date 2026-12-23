❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `services/autenticacao/src/aplicacao/contas.ts`, `services/autenticacao/src/adaptadores/http/sessoes.controller.ts`, `services/autenticacao/src/adaptadores/http/comum.ts`, `services/autenticacao/test/redefinir-gestao.spec.ts`
Camada: back

# Task 1: Autenticação — recusa em senha/redefinir e SenhaRepetida

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/98-login-gestor-e-isolamento`), already checked out by the `implementar` step. The base is `origin/dev` (`feff2b2` ou sucessor em `dev`).

This is task 1 of 8. No earlier task is required. Tasks 2 e 3 correm na mesma onda em outras worktrees e não estão aqui.

Premissas medidas em 23 dez 2026 contra `origin/dev` (`feff2b2`):
- `services/autenticacao/src/aplicacao/contas.ts` ainda não tem `SenhaRepetida`; `definirSenha` não compara com o hash atual e `redefinirPeloLogin` não filtra papel `gestao`/`gestao_unidade`.
- `services/autenticacao/src/adaptadores/http/sessoes.controller.ts` aceita senha de ao menos 4 caracteres em `POST /v1/senha/redefinir` e não trata `SenhaRepetida`.
- `services/autenticacao/src/adaptadores/http/comum.ts` mapeia apenas `ConflitoConta` (409) e `ContaAusente` (404).
- `services/autenticacao/test/` contém apenas `entrar.spec.ts` e `senhas.spec.ts`; não existe `redefinir-gestao.spec.ts`.

## Scope

Parte de `services/autenticacao` descrita em `### Autorização e sessão` e `## Plano de testes`:
- Em `contas.ts`: classe `SenhaRepetida`; em `definirSenha`, quando a conta está com `senhaTemporaria === true` e o pedido grava `temporaria: false`, comparar via `senhas.confere` e recusar senha igual à temporária sem alterar senha/marca nem apagar sessões; manter `temporaria: true` sem essa recusa; em `redefinirPeloLogin`, recusar contas com papel `gestao` ou `gestao_unidade` (mesmo erro de login inexistente → 401 `Login ou senha não conferem.`).
- Em `comum.ts`: `responderErro` mapeia `SenhaRepetida` para 400 `{ mensagem: "A senha nova precisa ser diferente da temporária.", codigo: "senha_repetida" }`.
- Em `sessoes.controller.ts`: `POST /v1/senha/redefinir` exige senha de 8 a 128 caracteres (400 `A senha nova precisa ter de 8 a 128 caracteres.`) e propaga `SenhaRepetida` como 400 `senha_repetida` em vez de 500.
- Novo teste Jest `services/autenticacao/test/redefinir-gestao.spec.ts` cobrindo todos os cenários da spec para este serviço (recusa 401 de `gestao` e `gestao_unidade`, profissional com senha temporária conseguindo redefinir, 400 para 4–7 caracteres, `PUT /v1/contas/:id/senha` e `POST /v1/senha/redefinir` com `senha_repetida` 400 mantendo marca temporária, senha diferente gravando e limpando marca, `temporaria: true` com mesma senha continuando a gravar).

Fora: `services/api`, `packages/api-client` e `apps/gestao`.

## Verification

- Command that must pass: `pnpm --filter @todasaude/autenticacao test` a partir da raiz do repositório.
- Acceptance criteria covered: parte do critério 1 e do critério 3 da fase #98 (critérios 8 e 10 da spec do épico).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #98`.
