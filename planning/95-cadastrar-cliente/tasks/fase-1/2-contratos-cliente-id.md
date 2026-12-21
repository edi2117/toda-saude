❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `packages/contracts/src/cliente.ts`, `packages/contracts/src/index.ts`, `packages/contracts/src/paciente.ts`, `packages/contracts/src/profissional.ts`, `packages/contracts/src/unidade.ts`, `packages/contracts/src/campanha.ts`, `packages/contracts/src/usuarios.ts`, `packages/contracts/src/cliente-id.spec.ts`
Camada: back

# Task 2: Contratos de cliente e clienteId

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/96-modelo-semente-vinculo`), already checked out by the `implementar` step.

This is task 2 of 6. No earlier task is required. Task 1 runs in the same wave, in another worktree.

Premissas desta sessão, código de `origin/dev` `2580bc5`:
- Existem `packages/contracts/src/paciente.ts`, `profissional.ts`, `unidade.ts`, `campanha.ts`, `usuarios.ts` e `index.ts`.
- `git grep clienteId` nesses contratos, no api-client e na gestão não devolveu linha.
- Os esquemas de alteração atuais não declaram `clienteId`. A spec manda o esquema de criação aceitar o campo e o de alteração continuar sem ele.

## Scope

Contrato novo `packages/contracts/src/cliente.ts`, exportado em `packages/contracts/src/index.ts`. Esquemas derivados de criação de paciente, profissional, unidade, campanha e `POST /gestao/usuarios` que aceitam `clienteId`, como `### Cadastros existentes`. Os esquemas de alteração continuam sem o campo.

Não implementa rota, insert, api-client nem formulário. Não exige `clienteId` no esquema de criação: a ausência continua sendo 400 na API, na task 3.

`corpoProfissional` e `corpoCampanha` terminam em refinamento e não aceitam `.extend` direto. O esquema de criação extrai o objeto base, acrescenta `clienteId` e reaplica o refinamento. O esquema de alteração continua sem o campo.

## Verification

- Command that must pass: `node --test packages/contracts/src/cliente-id.spec.ts services/api/test/pacientes-contrato.test.ts services/api/test/profissionais-contrato.test.ts` a partir da raiz do repositório. `cliente-id.spec.ts` afirma que cada esquema de criação preserva `clienteId` e cada esquema de alteração o descarta. As suítes atuais continuam passando, porque o campo novo é aceito e não obrigatório no esquema.
- Acceptance criteria covered: preparação do critério 2 da fase #96. A recusa sem `clienteId` é da task 3.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order.
3. Flip the first line of this file to `✅ Status: Complete` — before the commit.
4. Commit from the worktree root, message ending with the trailer `Card: #96`.
