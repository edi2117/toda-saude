❌ Status: Not Started

# Task 4: Testes do backend da unidade

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/60-cadastro-e-lista-de-unidades/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 4 of 7. Tasks 1–3 (contrato, backend, cliente) are already in the codebase.

## Scope

`services/api/test/unidades.test.ts` — testes do serviço e do contrato, padrão das suites existentes (`profissionais.test.ts` para partes puras, `campanhas.test.ts` para integração com pool + portas falsas). Usar `criarPool`, `migrar`, portas falsas (`verificarToken`, `lerUsuario`), arquivos falsos (`guardar`/`apagar`/`obter` em memória). Cobrir cada critério de aceite do spec que cabe em teste de serviço:

- cria unidade com obrigatórios preenchidos, responsável e foto em branco → aparece na listagem
- recusa nome vazio / e-mail inválido
- recusa e-mail duplicado → 409
- permite nome duplicado
- edição altera campos e grava auditoria (tabela `auditoria`, `ficha='unidade'`, `acao='editar'`, `valor_anterior`/`valor_novo`)
- guarda foto e rota conceito `/foto` devolve os bytes (porta falsa `obter` devolve buffer)
- recusa papel não-gestão → 403 (porta falsa `verificarToken` retorna identidade sem papel `gestao`)
- listagem e busca por nome (insensível a acentos)

Não subir servidor Nest (testes contra pool + portas falsas, como `profissionais.test.ts`).

Out of scope: testes de frontend, e2e.

Depends on: tasks 1–3 (tabela, serviço, contrato existentes).

## Verification

- `cd services/api && node --test test/unidades.test.ts` — todos os testes verdes.
- `npx tsc --noEmit -p services/api/tsconfig.json` ainda green (arquivo de teste excluído pelo tsconfig, mas garantir que nada quebrou).

## Completion Checklist

- [ ] `unidades.test.ts` criado per spec, cobre todos os critérios listados
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #60` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
