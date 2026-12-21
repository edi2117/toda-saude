❌ Status: Not Started
Onda: 3
Depende de: 3
Toca: `services/api/src/cadastro/cadastro.spec.ts`, `services/api/test/campanhas.test.ts`, `services/api/test/pacientes.test.ts`, `services/api/test/pacientes-contrato.test.ts`, `services/api/test/profissionais.test.ts`, `services/api/test/profissionais-contrato.test.ts`, `services/api/test/profissionais-foto.test.ts`, `services/api/test/unidades.test.ts`
Camada: test

# Task 6: Testes atuais gravam cliente

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/96-modelo-semente-vinculo`), already checked out by the `implementar` step.

This is task 6 of 6. Task 3 is already in the codebase. Task 5 runs in the same wave, in another worktree.

Premissas desta sessão, código de `origin/dev` `2580bc5`:
- `services/api/test` tem `campanhas.test.ts`, `pacientes-contrato.test.ts`, `pacientes.test.ts`, `profissionais-contrato.test.ts`, `profissionais-foto.test.ts`, `profissionais.test.ts` e `unidades.test.ts`.
- A spec lista essas suítes, e `services/api/src/cadastro/cadastro.spec.ts`, como testes que inserem usuário ou ficha sem as colunas novas, ou que criam cadastro como admin sem `clienteId`.
- O `migrar` do próprio teste passa a aplicar a 010 e a semente. O admin de teste envia o id da semente.
- `unidades.test.ts` apaga unidade direto. Isso só continua válido enquanto o próprio teste não criar paciente ligado a ela.

## Scope

Ajustar as suítes listadas em `## File Change Summary` e em `## Plano de testes` para a 010: gravar `cliente_id` onde o teste insere linha, e o admin de teste enviar o id da semente. Limpeza que apaga unidade depois de paciente ligado apaga ou desliga o paciente antes.

Cada suíte usa `services/api/test/banco-descartavel.ts` e não o banco `todasaude`. `cadastro.spec.ts` deixa de fixar `BANCO` no banco vivo: `urlDoBanco()`, o `DATABASE_URL` da API de teste e as leituras de `usuario` e `paciente` usam o banco descartável. `GET /v1/eu/cadastro` lê `autenticacao_conta` pela conexão da API (`services/api/src/cadastro/eu.controller.ts:63`), e `migrar` não cria essa tabela. O setup dessa suíte cria no banco descartável a tabela vazia com o mesmo DDL de `services/autenticacao/src/main.ts:41`. A 010 não ganha essa tabela. `criarConta` e `apagarConta` continuam no banco do serviço de autenticação; o teste que desativa a conta grava essa linha também no banco descartável, porque o join da API lê dali. O `before` de `campanhas.test.ts` e de `unidades.test.ts` hoje recusa banco sem `schema_migracao` e só depois chama `migrar`; no banco descartável essa checagem passa a rodar depois de `migrar`. As contagens de `unidades.test.ts` que hoje leem a tabela inteira passam a valer no banco descartável, ou contam só o que o teste criou. Os corpos de criação que o teste envia à API passam a incluir o id da semente. As suítes que injetam o esquema de criação (`pacientes.test.ts`, `campanhas.test.ts` e o mesmo padrão nas outras) passam o esquema derivado que aceita `clienteId`; o esquema antigo descarta a chave e a API responderia 400.

Não reescreve o teste de migration da task 1 nem os casos novos de `clientes.test.ts` da task 3. Não cobre isolamento do gestor, login nem tela de cliente.

Nesta fase o fake de `lerUsuario` e a linha local do admin, exigidos por `exigirGestaoLocal`, ficam na fase 3. Esta task só fecha o que a 010 e o `clienteId` do admin quebram nas suítes atuais.

## Verification

- Command that must pass: `node --test services/api/src/cadastro/cadastro.spec.ts services/api/test/campanhas.test.ts services/api/test/pacientes.test.ts services/api/test/pacientes-contrato.test.ts services/api/test/profissionais.test.ts services/api/test/profissionais-contrato.test.ts services/api/test/profissionais-foto.test.ts services/api/test/unidades.test.ts` a partir da raiz do repositório, com o compose da dev e com cada suíte no banco descartável. Depois do comando, `select nome from schema_migracao where nome = '010_cliente.sql'` no banco `todasaude` continua vazio, e `select count(*) from unidade` continua 45.
- Acceptance criteria covered: critério 3 da fase #96, nas suítes que já criam cadastro.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order.
3. Flip the first line of this file to `✅ Status: Complete` — before the commit.
4. Commit from the worktree root, message ending with the trailer `Card: #96`.
