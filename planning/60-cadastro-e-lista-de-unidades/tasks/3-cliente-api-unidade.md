❌ Status: Not Started

# Task 3: Cliente HTTP da unidade

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/60-cadastro-e-lista-de-unidades/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 3 of 7. Tasks 1–2 (contrato e backend) are already in the codebase.

## Scope

Cliente da API para `unidade`, seguindo o padrão de `packages/api-client/src/campanhas.ts` (função `pedir<T>` genérica, `Resposta<T>`, `urlDaApi`, `urlDaApiPublica`):
- `packages/api-client/src/unidades.ts` — tipo `Unidade = { id, nome, endereco, telefone, email, horarioDeFuncionamento, responsavel, fotoChave, criadoEm }`; `listarUnidades(base, token, q?)` → `GET /unidades?q=`; `criarUnidade(base, token, formulario: FormData)` → `POST /unidades` (envia `FormData`, não JSON); `obterUnidade(base, token, id)` → `GET /unidades/:id`; `atualizarUnidade(base, token, id, formulario: FormData)` → `PATCH /unidades/:id` (envia `FormData`).
- `packages/api-client/src/index.ts` — exporta `unidades.ts` (tipo `Unidade` e as 4 funções), ao lado das exportações existentes (`campanhas`, `profissionais`, `sessao`).

Out of scope: backend, frontend, testes.

Depends on: task 1 (contrato) and task 2 (rotas da API existentes).

## Verification

- `node --input-type=module -e "import('./packages/api-client/src/unidades.ts').then(m=>console.log('tipos', typeof m.listarUnidades, typeof m.criarUnidade, typeof m.obterUnidade, typeof m.atualizarUnidade))"` — módulo carrega e exporta as 4 funções.
- `npx tsc --noEmit -p services/api/tsconfig.json` ainda green (alteração no `index.ts` do cliente não quebra a API; manter consistência).

## Completion Checklist

- [ ] `unidades.ts` criado per spec
- [ ] `index.ts` exporta as funções de unidade
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #60` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
