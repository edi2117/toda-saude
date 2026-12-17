❌ Status: Not Started

# Task 4: Lista na gestão

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/70-pacientes-gestao-e-resumo/spec.md`](../../spec.md) — follow strictly.
- Premissa: `/cadastros/pacientes` na `dev` é placeholder; paginação 20 no cliente como profissionais.

This is task 4 of 6 (Fase A). Tasks 1–3 already in the codebase. Card: `#82`.

## Scope

- Substituir o placeholder em `apps/gestao/app/cadastros/pacientes/page.tsx` pela lista: busca (nome/CPF/CNS/e-mail), Limpar/Buscar, filtro situação (todos por padrão), 20/página, colunas da spec, avatar (proxy Bearer→blob ou iniciais), toggle Status com diálogo de confirmação.
- Usar `api-client` / padrões visuais de profissionais e unidades.
- **Não** formulário de cadastro/edição completo, convênio inline nem resumo clínico (tasks 5–6). Link para novo/ficha pode existir.

## Verification

- Command(s): `node --experimental-strip-types --test test/pacientes.test.ts` continua verde; typecheck do gestao sem erros novos nos arquivos desta task (ignorar erros pré-existentes alheios).
- Acceptance criteria covered: critério 1 (UI lista/toggle/busca).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present verification first, then risk-ranked reading order.
3. Commit with trailer `Card: #82`.
4. Flip to `✅ Status: Complete`.
