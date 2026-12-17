❌ Status: Not Started

# Task 5: Cadastro e edição

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/70-pacientes-gestao-e-resumo/spec.md`](../../spec.md) — follow strictly.
- Decisões: JSON + foto separada; senha temporária gerada; ViaCEP como profissionais.

This is task 5 of 6 (Fase A). Tasks 1–4 already in the codebase. Card: `#82`.

## Scope

- `apps/gestao/app/cadastros/pacientes/novo/page.tsx` e formulário compartilhado usado também na edição em `[id]`: campos do `corpoPaciente`, ViaCEP, checkbox criar acesso no create, upload/remoção de foto via rotas de foto, exibição da senha temporária quando a API devolver, botão gerar senha na edição.
- **Não** seção convênio nem resumo clínico (task 6). **Não** apps/paciente.

## Verification

- Command(s): `node --experimental-strip-types --test test/pacientes.test.ts`; typecheck gestao sem erros novos nos arquivos desta task.
- Acceptance criteria covered: critério 2 (UI cadastro/edição/foto/acesso).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present verification first, then risk-ranked reading order.
3. Commit with trailer `Card: #82`.
4. Flip to `✅ Status: Complete`.
