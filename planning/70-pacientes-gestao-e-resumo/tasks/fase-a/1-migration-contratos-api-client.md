❌ Status: Not Started

# Task 1: Migration 008 + contratos + api-client

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/70-pacientes-gestao-e-resumo/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).
- Premissas medidas da spec: tabela `paciente` já existe; usar **`008_paciente_prontuario.sql`** (não 007); SQL idempotente.

The code lives in the `toda-saude-municipal-ia/` directory of the workspace (worktree do card) — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 1 of 6 (Fase A). Card trailer: `#82`.

## Scope

- Criar `services/api/db/008_paciente_prontuario.sql` conforme a spec (colunas + tabelas clínicas; `IF NOT EXISTS`).
- Criar/ajustar `packages/contracts/src/paciente.ts` e export em `index.ts` (`corpoPaciente`, `corpoConvenioPaciente`, `corpoSituacaoPaciente`, tipos de resposta).
- Criar/ajustar `packages/api-client/src/pacientes.ts` e export em `index.ts` (funções listadas na spec; podem retornar erro se a API ainda não existir — assinaturas corretas).
- Remover ou renomear qualquer `007_paciente_prontuario.sql` do WIP para não colidir com `007_conselho_opcional.sql`.
- **Não** implementar rotas Nest, telas, semente nem `/v1/paciente`.

## Verification

- Command(s) that must pass: aplicar migration no Postgres de teste/local (`migrar` / restart API) e confirmar `008_paciente_prontuario.sql` em `schema_migracao`; `npx tsc --noEmit` nos packages tocados (ou do monorepo) sem erros novos nos arquivos desta task.
- Acceptance criteria covered: base do critério 2–3 (schema/contratos); nenhum critério de UI ainda.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside the repo worktree, message ending with the trailer `Card: #82` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
