❌ Status: Not Started
Onda: 2
Depende de: 2
Toca: `packages/api-client/src/clientes.ts`, `packages/api-client/src/index.ts`, `packages/api-client/src/pacientes.ts`, `packages/api-client/src/profissionais.ts`, `packages/api-client/src/unidades.ts`, `packages/api-client/src/campanhas.ts`, `packages/api-client/src/usuarios.ts`
Camada: back

# Task 4: Api-client de clientes e clienteId

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/96-modelo-semente-vinculo`), already checked out by the `implementar` step.

This is task 4 of 6. Task 2 is already in the codebase. Task 3 runs in the same wave, in another worktree.

Premissas desta sessão, código de `origin/dev` `2580bc5`:
- Existem `packages/api-client/src/pacientes.ts`, `profissionais.ts`, `unidades.ts`, `campanhas.ts`, `usuarios.ts` e `index.ts`.
- Não existe `packages/api-client/src/clientes.ts`.
- A gestão chama `criarPaciente`, `criarProfissional`, `criarUnidade` e `criarCampanha` a partir das páginas de cadastro novo.

## Scope

`packages/api-client/src/clientes.ts` com a leitura de `GET /clientes`, exportada em `index.ts`. Os clientes de criação de paciente, profissional, unidade, campanha e usuário passam a enviar `clienteId` quando o chamador o informa. Os tipos `Paciente` e `Unidade` passam a expor `clienteId`, para a edição da task 5 filtrar a unidade pelo cliente da ficha.

Não altera tela, rota nem contrato. Não cria cliente pela API: `POST /clientes` é da fase 2.

## Verification

- Command that must pass: `apps/gestao/node_modules/typescript/bin/tsc -p apps/gestao --noEmit --pretty false --incremental false` a partir da raiz do repositório, depois de o api-client compilar no mesmo `tsc` do pacote que a gestão já importa. A gestão ainda não chama a função nova; o tipo exportado precisa existir.
- Acceptance criteria covered: preparação do critério 3 da fase #96. O envio pela tela é da task 5.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order.
3. Flip the first line of this file to `✅ Status: Complete` — before the commit.
4. Commit from the worktree root, message ending with the trailer `Card: #96`.
