❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `packages/api-client/src/clientes.ts`, `packages/api-client/src/index.ts`
Camada: back

# Task 2: Api-client criar, editar, obter e foto

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/97-cadastro-e-telas-de-cliente`), already checked out by the `implementar` step.

This is task 2 of 3. No earlier task is required. Task 1 runs in the same wave, in another worktree.

Premissas desta sessão, 21 dez 2026, código de `origin/dev` `859ee3b`:
- `packages/api-client/src/clientes.ts` só exporta `listarClientes` e o tipo `Cliente`.
- Unidade é o espelho multipart: `criarUnidade` / `atualizarUnidade` / `obterUnidade` em `packages/api-client/src/unidades.ts`.
- A gestão ainda não tem pasta `apps/gestao/app/cadastros/clientes/`; as chamadas novas nascem na task 3.

## Scope

`packages/api-client/src/clientes.ts` (e export em `index.ts` se faltar):
- criar cliente via `POST /clientes` com `FormData` (campos + `imagem`);
- alterar via `PATCH /clientes/:id` com `FormData`;
- obter via `GET /clientes/:id`;
- baixar a foto com `Authorization`, no padrão autenticado que a foto do paciente já usa (a foto do cliente exige sessão).

Não altera rota, contrato Zod, menu nem tela. A implementação HTTP da API é da task 1; esta task só fecha o cliente TypeScript que a task 3 importa.

## Verification

- Command that must pass: `apps/gestao/node_modules/typescript/bin/tsc -p apps/gestao --noEmit --pretty false --incremental false` a partir da raiz do repositório, depois de o api-client compilar no mesmo `tsc` do pacote que a gestão já importa. A gestão ainda pode não chamar as funções novas; os tipos e exports precisam existir.
- Acceptance criteria covered: preparação dos critérios 1–2 da fase #97 para a tela.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order.
3. Flip the first line of this file to `✅ Status: Complete` — before the commit.
4. Commit from the worktree root, message ending with the trailer `Card: #97`.
