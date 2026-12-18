✅ Status: Complete

# Task 2: Guard admin/gestor, mapper perfil→papel e endpoint validar

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/81-criar-cadastro-de-usuario-perfis/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 2 of 7. Depends on task 1 (migration applied).

## Scope

Create/update in `services/api/src/auth/`:
- `perfil-mapper.ts` (novo): mapper `perfilParaPapel(perfil: string, profissionalPapel?: string)` — `paciente`→`cidadao`, `profissional`→usa `profissional.papel` gravado, `admin`→`gestao`, `gestor`→`gestao_unidade`; substitui `papelCasa` de `services/api/src/sessao/token.ts:53-60`
- `guard-admin-gestor.ts` (novo): guard `exigirAdminOuGestor` que resolve `usuario` por `conta_id`, exige `perfil in ('admin','gestor')`; hierarquia: admin cria/inativa tudo exceto própria conta e último admin ativo; gestor cria/inativa `paciente`/`profissional`; 403 em `admin`/`gestor`; escopo global do gestor
- `validar.controller.ts` (novo): `POST /v1/auth/validar` — recebe token externo em `Authorization: Bearer`, reutiliza lógica de `abrirSessao`: resolve `usuario` por `conta_id`, exige `situacao='ativo'` e perfil permitido, responde 200 `{ usuarioId, perfil, situacao, acoesRequeridas }` ou 401/403 (`conta_inativa`); `acoesRequeridas` inclui `UPDATE_PASSWORD` quando senha temporária
- Atualizar `services/api/src/sessao/token.ts` para usar novo mapper
- Registrar `ValidarController` em `app.module.ts`

## Verification

- `npx tsc --noEmit -p services/api/tsconfig.json` green
- Testes unitários do guard: admin cria/inativa tudo; gestor bloqueado em admin/gestor; gestor cria/inativa paciente/profissional; auto-inativação 409; último admin 409
- Testes do endpoint validar: login de bloqueado 403 sem sessão; login de ativo com troca obrigatória; senha temporária antiga rejeitada após troca; gestão valida local e rejeita token de conta bloqueada

## Completion Checklist

- [ ] All files created/updated per spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #85` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.