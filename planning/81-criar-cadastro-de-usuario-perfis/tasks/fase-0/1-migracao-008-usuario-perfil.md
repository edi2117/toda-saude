✅ Status: Complete

# Task 1: Migration 008 — usuário, perfil e inativação

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/81-criar-cadastro-de-usuario-perfis/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 1 of 7. Phase 1 (card #85) covers: Modelo de dados; Autenticação e mapeamento; Criação de usuário. Criteria: 1, 2, 3, 4, and part of 5.

## Scope

Create migration `services/api/migrations/008_usuario_perfil.sql`:
- Add `perfil text not null` with check `in ('paciente','profissional','admin','gestor')` to `usuario`
- Add `motivo_inativacao text`, `inativado_em timestamptz`, `inativado_por uuid references usuario(id)` to `usuario`
- Extend `tipo` check to include `gestor`
- Backfill: `cidadao`→`paciente`, `profissional`→`profissional`, `administrador`→`admin`
- Create index on `usuario(perfil, situacao)`
- Do NOT recreate `conta_id` (already exists from migration 005)
- `tipo` remains as legacy until later phase

## Verification

- `psql -h 127.0.0.1 -U todasaude -d todasaude -c "\d usuario"` shows new columns and constraints
- `psql -h 127.0.0.1 -U todasaude -d todasaude -Atc "select perfil, situacao, count(*) from usuario group by 1,2"` shows backfill: `paciente|ativo|0`, `profissional|ativo|42`, `admin|ativo|1`
- Migration applies idempotently via `schema_migracao` table

## Completion Checklist

- [ ] Migration file created per spec
- [ ] Migration applied and verified on dev DB
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #85` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.