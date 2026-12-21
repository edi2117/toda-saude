✅ Status: Complete
Onda: 2
Depende de: 1, 2
Toca: `services/api/src/clientes/`, `services/api/src/app.module.ts`, `services/api/src/auth/guard.ts`, `services/api/src/auth/guard-admin-gestor.ts`, `services/api/src/auth/validar.controller.ts`, `services/api/src/pacientes/paciente.service.ts`, `services/api/src/pacientes/paciente.controller.ts`, `services/api/src/profissionais/criar.ts`, `services/api/src/profissionais/profissionais.controller.ts`, `services/api/src/usuarios/usuarios.service.ts`, `services/api/src/usuarios/usuarios.controller.ts`, `services/api/src/unidades/unidade.service.ts`, `services/api/src/unidades/unidade.controller.ts`, `services/api/src/campanhas/campanhas.service.ts`, `services/api/src/campanhas/campanhas.controller.ts`, `services/api/test/clientes.test.ts`, `dev/semente/unidades.mjs`, `dev/semente/campanhas.mjs`, `dev/semente/pacientes.mjs`
Camada: back

# Task 3: GET /clientes e inserts com cliente

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/96-modelo-semente-vinculo`), already checked out by the `implementar` step.

This is task 3 of 6. Tasks 1 and 2 are already in the codebase. Task 4 runs in the same wave, in another worktree.

Premissas desta sessão, código de `origin/dev` `2580bc5`:
- Inserts de `usuario` sem `perfil`: `guard.ts:146`, `paciente.service.ts:372` e `:727`, `profissionais/criar.ts:193`. `POST /gestao/usuarios` já grava `perfil` (`usuarios.service.ts:242`).
- Inserts sem `cliente_id`: `paciente.service.ts:379`, `criar.ts:198`, `unidade.service.ts:228`, `campanhas.service.ts:209`, e os inserts de ficha em `usuarios.service.ts:250` e `:283`.
- Não há rota `GET /clientes`.
- Nesta fase o admin continua entrando com papel `gestao`. `exigirGestaoLocal`, `escopoDoCliente` e o login do gestor ficam na fase 3.

## Scope

Parte do admin em `### Cadastros existentes` e só `GET /clientes` de `### API de cliente`:
- o admin autenticado lista os clientes, ordem por nome;
- `POST /pacientes`, `POST /profissionais`, `POST /unidades`, `POST /campanhas` e `POST /gestao/usuarios` do admin exigem `clienteId`, respondem 400 `Escolha o cliente.` quando falta ou o id não existe, e gravam `cliente_id` no registro e no usuário criado junto;
- admin criando admin não envia `clienteId`; se enviar, 400 `Administrador não fica em cliente.`;
- `exigirAdminOuGestor` passa a devolver o `cliente_id` do ator. O gestor usa o próprio cliente; outro cliente responde 403 `Sem permissão para este cliente.`; a resolução acontece antes de `criarUsuario`. O login do gestor na tela continua fechado;
- `garantirAdministrador` grava `perfil = 'admin'` e `cliente_id` nulo; insert de usuário não admin grava `perfil` e `cliente_id`;
- a senha temporária de paciente sem `usuario_id` grava no usuário o `cliente_id` da ficha;
- unidade de outro cliente no `POST` e no `PATCH` de paciente responde como a spec, e não 503 da chave composta;
- `PATCH` e `PUT` de alteração que tragam `clienteId` no corpo bruto respondem 400 `Cliente não muda neste cadastro.`, pelo helper da spec;
- `POST /unidades` e `POST /campanhas` sobem o limite do multipart para caber `clienteId`, e `PATCH /unidades/:id` sobe o limite para o `clienteId` extra chegar ao helper, como a spec manda;
- leitura de unidade e de paciente devolve `clienteId`, para o select da task 5;
- os três scripts de `dev/semente/` enviam o id da semente, para `./dev.sh seed` continuar criando unidade, campanha e paciente.

`GET /clientes` nesta fase atende o admin com o guard que `origin/dev` já usa para a gestão. Não abre login de gestor.

Emenda 2026-12-21: `ValidarController` passa a injetar `POOL` e `PORTAS` e o factory sai de `app.module.ts`, sem mudar a resposta de `POST /v1/auth/validar` de `origin/dev`. Sem isso a API desta branch não sobe e o teste HTTP desta task não roda.

Fora: `POST`, `PATCH` e foto de cliente; menu; `escopoDoCliente` nas listas; 409 do gestor; primeira senha; ajuste das suítes antigas (task 6). A lista do gestor filtrada por cliente fica na fase 3.

O teste novo `services/api/test/clientes.test.ts` cobre o que esta fase fecha na API: `GET /clientes` do admin devolve a semente; os `POST` sem `clienteId` e com id inexistente respondem 400 e não chamam `criarUsuario`; cada criação grava `cliente_id` e `perfil`; `POST /gestao/usuarios` cobre gestor com cliente, admin sem cliente e falta do id; o primeiro `GET /eu` de admin sem linha local grava o admin. Os casos de criar e editar cliente ficam na fase 2.

A suíte usa `services/api/test/banco-descartavel.ts`, aplica a 010 nesse banco e o apaga no fim. Não usa o banco `todasaude`. Não roda as suítes antigas contra `todasaude`.

## Verification

- Command that must pass: `node --test services/api/test/clientes.test.ts` a partir da raiz do repositório, com Postgres, autenticação e MinIO do compose. Depois do comando, `select nome from schema_migracao where nome = '010_cliente.sql'` no banco `todasaude` continua vazio.
- Acceptance criteria covered: critérios 2 e 3 da fase #96, no caminho da API.

## Completion Checklist

- [x] Everything in scope implemented per the spec
- [x] Verification command green
- [x] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order.
3. Flip the first line of this file to `✅ Status: Complete` — before the commit.
4. Commit from the worktree root, message ending with the trailer `Card: #96`.
