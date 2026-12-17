❌ Status: Not Started

# Task 1: Migration e contrato da unidade

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/60-cadastro-e-lista-de-unidades/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 1 of 7. No prior tasks.

## Scope

Create the database table and the Zod contract for `unidade`, and nothing else:
- `services/api/db/006_unidades.sql` — table `unidade` exactly as in the spec's `## Implementation Details > Banco e migration` (columns, checks, `unique(email)`, NOT NULL fields, `criado_em` default). Non-destructive, does not touch existing tables.
- `packages/contracts/src/unidade.ts` — `texto()` reused from `packages/contracts/src/profissional.ts`; `corpoUnidade` Zod schema with `nome`, `endereco`, `telefone`, `email` (e-mail validation, required), `horarioDeFuncionamento`, `responsavel` optional, `removerFoto: z.literal("true").optional().default(null)`; types `CorpoUnidade` and `Unidade`.

Out of scope: backend service/controller, frontend, tests, MinIO.

Depends on: nothing. The migration must apply cleanly on top of `005_conta_autenticacao.sql`.

## Verification

- Apply `006_unidades.sql` against the dev database (`postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude`) and confirm `select to_regclass('public.unidade')` returns `unidade`, and `unique(email)` exists (`select conname from pg_constraint where conname like 'unidade_email_key'`).
- Smoke-check the contract: `node --input-type=module -e "import('./packages/contracts/src/unidade.ts').then(m=>{const ok=m.corpoUnidade.safeParse({nome:'UBS Centro',endereco:'Rua X, 10',telefone:'51999999999',email:'ubs@saude.local',horarioDeFuncionamento:'segunda a sexta das 10 as 22'});const bad=m.corpoUnidade.safeParse({nome:'',endereco:'Rua X, 10',telefone:'51999999999',email:'ubs@saude.local',horarioDeFuncionamento:'segunda a sexta das 10 as 22'});console.log('valido',ok.success,'invalido-nome',!bad.success});}"` → `valido true` and `invalido-nome true`.
- `npx tsc --noEmit -p services/api/tsconfig.json` green (services/api compiles; `unidade.ts` is imported only later, but the file must be valid TS).

## Completion Checklist

- [ ] `006_unidades.sql` created per spec, applies on dev DB
- [ ] `unidade.ts` contract created per spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #60` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
