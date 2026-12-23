✅ Status: Complete
Onda: 1
Depende de: —
Toca: `services/api/src/clientes/`, `services/api/src/main.ts`, `services/api/src/app.module.ts`, `services/api/test/clientes.test.ts`
Camada: back

# Task 1: API criar, editar e foto do cliente

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/97-cadastro-e-telas-de-cliente`), already checked out by the `implementar` step. The spec base is `origin/dev` after o merge da fase 1 (`859ee3b` ou sucessor em `dev`).

This is task 1 of 3. No earlier task is in the code. Task 2 runs in the same wave, in another worktree.

Premissas desta sessão, 21 dez 2026, código de `origin/dev` `859ee3b`:
- `services/api/src/clientes/clientes.controller.ts` só registra `GET /clientes`. O serviço só exporta `listarClientes` e `resolverClienteDoCadastro`.
- Não existem `clientes/minio.ts` nem `clientes.arquivos.ts`. `main.ts` liga MinIO de unidade, paciente, profissional e campanha; não liga o do cliente.
- `packages/contracts/src/cliente.ts` já tem `corpoCliente` (nome, tipo, endereço, telefone, e-mail).
- `services/api/test/clientes.test.ts` cobre `GET /clientes` e inserts com `clienteId` da fase 1; não cobre criar, editar nem foto de cliente.
- Banco vivo `todasaude`: `to_regclass('public.cliente')` vazio nesta medição. A suíte continua em banco descartável; não aplica a 010 no banco vivo.
- Nesta fase o admin continua entrando com o guard que a fase 1 já usa. `exigirGestaoLocal`, recorte do gestor em `GET /clientes` e ficha só-leitura do gestor ficam na fase 3 (#98).

## Scope

`### API de cliente` e os casos de `services/api/test/clientes.test.ts` desta fase, só o que a fase 2 fecha:
- `POST /clientes` — admin, multipart com `imagem` obrigatória, 201; foto sobe antes da transação, prefixo `cliente/`, balde `fotos`, tipo pelos bytes;
- `PATCH /clientes/:id` — só admin; altera nome, tipo, endereço, telefone, e-mail e foto; semente pode receber contato e foto; depois de gravados, endereço/telefone/e-mail/foto não voltam a vazio;
- `GET /clientes/:id` — admin (gestor do próprio cliente fica na fase 3);
- `GET /clientes/:id/foto` — admin nesta fase; sem foto, 404; `Cache-Control: private, no-store` e `nosniff`;
- auditoria `criar` / `alterar` com `quando = now()`;
- MinIO do cliente registrado em `main.ts`.

O teste `services/api/test/clientes.test.ts` ganha os casos da fase 2 listados no `## Plano de testes`: criação completa; 400 sem campo obrigatório, e-mail inválido, nome com 121 caracteres, imagem inválida ou acima de 5 MB; nada gravado nesses casos; gestor, profissional e paciente recebem 403 ao criar e ao alterar; nomes iguais aceitos; PATCH da semente preenche e recusa voltar a vazio; troca de foto. Os casos de `GET /clientes` e inserts da fase 1 permanecem verdes.

Fora: api-client de escrita, menu, telas, login do gestor, `escopoDoCliente`, isolamento.

## Verification

- Command that must pass: `node --test services/api/test/clientes.test.ts` a partir da raiz do repositório, com Postgres, autenticação e MinIO do compose, em banco descartável. Depois do comando, `select nome from schema_migracao where nome = '010_cliente.sql'` no banco `todasaude` continua vazio.
- Acceptance criteria covered: critérios 1–3 da fase #97, no caminho da API.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order.
3. Flip the first line of this file to `✅ Status: Complete` — before the commit.
4. Commit from the worktree root, message ending with the trailer `Card: #97`.
