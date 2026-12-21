❌ Status: Not Started
Onda: 3
Depende de: 3, 4
Toca: `apps/gestao/app/cadastros/pacientes/formulario.tsx`, `apps/gestao/app/cadastros/pacientes/novo/page.tsx`, `apps/gestao/app/cadastros/pacientes/[id]/page.tsx`, `apps/gestao/app/cadastros/profissionais/formulario.tsx`, `apps/gestao/app/cadastros/profissionais/novo/page.tsx`, `apps/gestao/app/cadastros/profissionais/[id]/page.tsx`, `apps/gestao/app/cadastros/unidades/novo/page.tsx`, `apps/gestao/app/cadastros/campanhas/novo/page.tsx`, `apps/gestao/test/clientes.test.ts`
Camada: front

# Task 5: Formulários enviam clienteId

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/96-modelo-semente-vinculo`), already checked out by the `implementar` step.

This is task 5 of 6. Tasks 3 and 4 are already in the codebase. Task 6 runs in the same wave, in another worktree.

Premissas desta sessão, código de `origin/dev` `2580bc5`:
- Cadastro novo chama a API em `pacientes/novo/page.tsx:59`, `profissionais/novo/page.tsx:60`, `unidades/novo/page.tsx:48` e `campanhas/novo/page.tsx:43`.
- Não há pasta `apps/gestao/app/cadastros/clientes/` nem teste `apps/gestao/test/clientes.test.ts`.
- Nesta fase só existe a semente, até a verificação pós-deploy criar o segundo cliente. Com um só cliente, o select do admin já vem escolhido.

## Scope

`## Implementation Details` / `### Telas`, só o que esta fase fecha: os formulários de paciente, profissional, unidade e campanha do admin escolhem o cliente e enviam `clienteId`. Com um cliente na lista, o select já vem escolhido. Com dois ou mais, começa vazio. No formulário de paciente, o select de unidade mostra só as unidades do cliente escolhido, e trocar o cliente limpa a unidade.

As páginas de edição reusam `formulario.tsx`. O campo novo não quebra esse tipo, e a edição não envia `clienteId`. Na edição de paciente, o select de unidade usa o `clienteId` da ficha.

O teste `apps/gestao/test/clientes.test.ts` desta fase cobre o select e o envio de `clienteId`. Menu Clientes, tela de cliente, login do gestor e primeira senha ficam nas fases 2 e 3.

## Verification

- Command that must pass: `node --test apps/gestao/test/clientes.test.ts apps/gestao/test/campanhas.test.ts` e `apps/gestao/node_modules/typescript/bin/tsc -p apps/gestao --noEmit --pretty false --incremental false`, a partir da raiz do repositório.
- Acceptance criteria covered: critério 3 da fase #96, no formulário do admin.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order.
3. Flip the first line of this file to `✅ Status: Complete` — before the commit.
4. Commit from the worktree root, message ending with the trailer `Card: #96`.
