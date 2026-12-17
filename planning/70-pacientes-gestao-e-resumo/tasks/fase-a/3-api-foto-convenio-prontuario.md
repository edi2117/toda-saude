❌ Status: Not Started

# Task 3: API foto + convênio + prontuário/demo

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/70-pacientes-gestao-e-resumo/spec.md`](../../spec.md) — follow strictly; deviation protocol if reality contradicts.
- Premissa: foto de profissional exige `exigirGestao` — copiar o padrão (`POST/DELETE/GET`, campo multipart `foto`, ≤ 5 MB constante própria do paciente).

This is task 3 of 6 (Fase A). Tasks 1–2 already in the codebase. Card: `#82`.

## Scope

- `POST|DELETE|GET /pacientes/:id/foto` (GET autenticado gestão; MinIO prefixo `paciente/`).
- `PUT /pacientes/:id/convenio` (`corpoConvenioPaciente`).
- `GET /pacientes/:id/prontuario` e `POST /pacientes/:id/prontuario/demo` (idempotente; só leitura + semente demo).
- Estender `pacientes.test.ts` (foto sem token → 401/403; demo não duplica).
- **Não** rotas `/v1/paciente` (Fase B). **Não** telas da gestão.

## Verification

- Command(s): `node --experimental-strip-types --test test/pacientes.test.ts`
- Acceptance criteria covered: foto/convênio/demo dos critérios 2–3 (API).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present verification first, then risk-ranked reading order.
3. Commit with trailer `Card: #82`.
4. Flip to `✅ Status: Complete`.
