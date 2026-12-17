❌ Status: Not Started

# Task 2: API CRUD + situação + acesso

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/70-pacientes-gestao-e-resumo/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).
- Premissas: `exigirGestao`, `senhaTemporaria()` / `criarUsuario` como no profissional; origem `equipe`.

The code lives in the worktree do card — **its own git repository**. Branch da spec já checked out por `/gm-implement`.

This is task 2 of 6 (Fase A). Tasks 1 already in the codebase. Card: `#82`.

## Scope

- Módulo `services/api/src/pacientes/`: `GET /pacientes`, `POST /pacientes`, `GET|PATCH /pacientes/:id`, `PATCH /pacientes/:id/situacao`, `POST /pacientes/:id/senha-temporaria`.
- Corpo JSON (`corpoPaciente` / `corpoSituacaoPaciente`); flag `criarAcesso` no create; resposta com `senhaTemporaria` quando couber.
- Unicidade CPF/e-mail/CNS; 409 com mensagens claras; motivo opcional na desativação com default da spec; auditoria.
- Registrar no `app.module` / wiring necessário.
- Testes em `services/api/test/pacientes.test.ts` cobrindo estes casos.
- **Não** foto MinIO, convênio, prontuário/demo, nem telas.

## Verification

- Command(s): from repo root or `services/api` as the project already does for other suites — `node --experimental-strip-types --test test/pacientes.test.ts` (casos desta task verdes).
- Acceptance criteria covered: partes API dos critérios 1–2 (lista query, CRUD, situação, acesso).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present verification first, then risk-ranked reading order.
3. Commit with trailer `Card: #82` (aprovação humana *ação irreversível*).
4. Flip this file to `✅ Status: Complete`.
