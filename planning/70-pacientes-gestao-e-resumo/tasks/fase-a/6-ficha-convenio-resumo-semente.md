❌ Status: Not Started

# Task 6: Ficha (404/rede, convênio, resumo) + semente gestão

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/70-pacientes-gestao-e-resumo/spec.md`](../../spec.md) — follow strictly.
- Dados clínicos: só leitura + demo; semente ≥35 pacientes **sem** conta demo `paciente`/`paciente` (isso é Fase B).

This is task 6 of 6 (Fase A). Tasks 1–5 already in the codebase. Card: `#82`.

## Scope

- Completar `apps/gestao/app/cadastros/pacientes/[id]/page.tsx`: mensagens/botões de 404 vs rede/5xx; seção Convênio inline; seção Resumo Clínico leitura + botão demo.
- `dev/semente/pacientes.mjs` + integração em `./dev.sh seed … pacientes` (≥35 variados para lista/paginação/filtros).
- Garantir suíte `pacientes.test.ts` cobrindo o plano de testes da Fase A (critérios 1–3).
- **Não** `apps/paciente`, **não** `GET/POST /v1/paciente`, **não** conta demo cidadão.

## Verification

- Command(s): `node --experimental-strip-types --test test/pacientes.test.ts` (suíte Fase A completa); semente executável sem erro.
- Acceptance criteria covered: critério 3 + fechamento da Fase A.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present verification first, then risk-ranked reading order.
3. Commit with trailer `Card: #82`.
4. Flip to `✅ Status: Complete`.
