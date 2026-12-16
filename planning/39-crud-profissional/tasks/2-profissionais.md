✅ Status: Complete
Onda: 2
Depende de: 1
Toca: `services/api/db/002_profissional_ficha.sql`, `services/api/src/db/migrate.ts`, `packages/contracts/src/profissional.ts`, `packages/api-client/src/profissionais.ts`, `services/api/src/profissionais/cbo.ts`, `services/api/src/profissionais/criar.ts`, `services/api/src/profissionais/profissionais.service.ts`, `services/api/test/profissionais.test.ts`, `apps/gestao/app/cadastros/profissionais/formulario.tsx`, `apps/gestao/app/cadastros/profissionais/page.tsx`, `apps/gestao/app/cadastros/profissionais/novo/page.tsx`, `apps/gestao/app/cadastros/profissionais/[id]/page.tsx`
Camada: back

# Task 2: Profissionais

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/39-crud-profissional/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: `corpoProfissional` and `001_profissional.sql` on `origin/main` lack the new ficha; `migrar` returns early after `001`; the measured `profissional` row has `cpf` null; `setValor` on `[id]/page.tsx` copies only eight keys; `fichaValida` in `profissionais.test.ts` lacks the new fields; council check has no `CRF`; layout/prints for lista/novo/editar are under `planning/39-crud-profissional/prints/`.

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step). Base is `origin/main` (`cbdc573`), not the `adaptadores/` tree of `feat/12`.

This is task 2 of 2. Task 1 is already in the codebase (admin shell, menu, `globals.css`, Administração texts).

## Scope

Spec sections: `## Requisitos & critérios de aceite` (all four), `### Migração`, `### Contrato e API`, `### Tela`, profissional screens in `### Layout aprovado em 13 dez 2026`, and `## Plano de testes` except `a home se chama Administração`.

In: additive migration `002_profissional_ficha.sql` and bootstrap; contract/client types, with `ResumoProfissional` on the collection and `FichaProfissional` on get/post/patch; create/get/patch of the full ficha; CPF/CNS 409 before the authentication account is created and on `23505`; no CPF or CNS values in auditoria; `CRF` on council check/type; gestão lista/novo/editar for profissional matching the prints (no nome da mãe, no RQE, no papel/conselho fields on the form); keep the existing one-time `senhaTemporaria` reveal and the `Nova senha temporária` button; `cargaHoraria` state outside `texto`; `setValor` copying the new ficha.

Out: admin rename/menu/placeholders (task 1); patients/campaigns/protocols/units fichas; editing `001_profissional.sql`; renaming `apps/gestao` or role `gestao`; a new password screen; joining professional CPF with `paciente`; returning civil fields from `GET /profissionais`.

Note: `## Execution` puts API and profissional UI in this single task (Eddie's cut). Follow that; do not open a third task.

## Verification

- Command that must pass: `node --experimental-strip-types --test services/api/test/profissionais.test.ts`
- Keep earlier cases green. Add the cases from `## Plano de testes`: `grava a ficha civil, o endereço e o vínculo`; `a lista não devolve a ficha civil`; `recusa cada mensagem da tabela de 400`; `CPF e CNS repetidos respondem 409`; `ficha sem os campos novos abre com nulo e aceita a ficha nova`; `check do conselho aceita CRF e recusa sigla fora da lista`. The first `migrar` in `semeia 83 CBOs e a segunda migração não duplica` leaves one row `002_profissional_ficha.sql`.
- No browser test for the three screens; visual contract is `prints/profissional-lista.png`, `profissional-novo.png`, `profissional-editar.png`.
- Acceptance criteria covered: criteria 1, 2, 3 and 4.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #39`.
