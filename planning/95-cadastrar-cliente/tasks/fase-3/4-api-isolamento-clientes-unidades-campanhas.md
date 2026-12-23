❌ Status: Not Started
Onda: 2
Depende de: 2
Toca: `services/api/src/clientes/`, `services/api/src/unidades/`, `services/api/src/campanhas/`, `services/api/test/clientes.test.ts`, `services/api/test/unidades.test.ts`, `services/api/test/campanhas.test.ts`
Camada: back

# Task 4: API — isolamento em clientes, unidades e campanhas

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/98-login-gestor-e-isolamento`), already checked out by the `implementar` step. The base is `origin/dev` (`feff2b2` ou sucessor em `dev`).

This is task 4 of 8. Task 2 (`AtorGestao`, `exigirGestaoLocal`, `escopoDoCliente`, `conflitoDoGestor`) já está no código. Tasks 5 e 6 correm nesta mesma onda em outras worktrees e não estão aqui.

Premissas medidas em 23 dez 2026 contra `origin/dev` (`feff2b2`):
- `clientes.service.ts` (linhas 107, 120, 132, 236, 358), `unidade.guard.ts:27`, `unidade.service.ts` (104, 163, 192, 358), `campanha.guard.ts:25` e `campanhas.service.ts` (110, 138, 165) ainda chamam `exigirGestao`.
- `clientes.controller.ts` não tem `ClientesGuard` e `PATCH /clientes/:id` usa `fields: 5, parts: 6` (insuficiente quando `clienteId` extra vem junto dos 5 campos).
- `unidade.controller.ts` serve `GET /unidades/:id/foto` sem guard, sem `authorization`, sem `escopoDoCliente` e sem `Cache-Control: private, no-store` / `X-Content-Type-Options: nosniff`.
- `campanhas.service.ts` ainda não devolve `clienteId` e `clienteNome` em `listarCampanhas`.
- Fakes de `PortasAutenticacao` em `unidades.test.ts:41-43`, `campanhas.test.ts:51-53` e `clientes.test.ts` precisam de `lerUsuario` e linha local de `admin` para `exigirGestaoLocal`.

## Scope

Migração completa de `clientes/`, `unidades/` e `campanhas/` para `exigirGestaoLocal` + `escopoDoCliente`, conforme `### Autorização e sessão`, `### API de cliente`, `### Cadastros existentes` e `## Plano de testes`:
- `clientes/`: novo `ClientesGuard` gravando `pedido.atorGestao` (`Sem permissão para cadastrar cliente.`); controller repassa o ator ao serviço; `GET /clientes`, `GET /clientes/:id` e `GET /clientes/:id/foto` (preservando `Cache-Control: private, no-store` e `X-Content-Type-Options: nosniff`) recortados para gestor (só próprio cliente; outro → 404 `Cliente não encontrado.`); `POST`/`PATCH` mantidos só para admin (403); ajustar limite multipart de `PATCH /clientes/:id` para `fields: 6, parts: 7` para `clienteId` chegar a `recusarClienteIdNaAlteracao`; manter congelada a assinatura atual de `resolverClienteDoCadastro` (já aceita `{ perfil: "admin" | "gestor"; clienteId: string | null }`).
- `unidades/`: `UnidadeGuard` chama `exigirGestaoLocal` (`Sem permissão para cadastrar unidade.`) e grava `pedido.atorGestao`; `GET /unidades/:id/foto` ganha `UnidadeGuard`, `escopoDoCliente` e cabeçalhos `Cache-Control: private, no-store` e `X-Content-Type-Options: nosniff`; listas, obtenção, criação (passando `ator` direto a `resolverClienteDoCadastro`), atualização (`UPDATE` com `escopoDoCliente` e `rowCount = 1`) e foto usam o ator recebido e `escopoDoCliente`; `chamar` recebe pedido Nest e aplica `conflitoDoGestor` + log sem PII.
- `campanhas/`: `CampanhaGuard` chama `exigirGestaoLocal` (`Sem permissão para cadastrar campanha.`) e grava `pedido.atorGestao`; `GET /campanhas`, `GET /campanhas/:id/imagem` e `POST /campanhas` (passando `ator` direto a `resolverClienteDoCadastro`) usam `exigirGestaoLocal` + `escopoDoCliente`; `listarCampanhas` e `criarCampanha` (inclusive fallback pós-commit) devolvem `clienteId` e `clienteNome`.
- Zero chamadas restantes de `exigirGestao(` em `clientes/`, `unidades/` e `campanhas/`.
- Atualizar fakes (`lerUsuario` + linha local de `admin`) nos testes `clientes.test.ts`, `unidades.test.ts` e `campanhas.test.ts` (mantendo todos os testes existentes verdes — inclusive a chamada a `listarProfissionais` em `campanhas.test.ts:854` — e cobrindo o recorte de `GET /clientes` para gestor). O teste do tamanho de 16 caracteres da senha de `POST /gestao/usuarios` entra na Task 7 (após a Task 5 trocar `Math.random` por `randomInt`).

Fora: `pacientes/`, `profissionais/`, `usuarios/`, `clientes-isolamento.test.ts` e `apps/gestao`.

## Verification

- Commands that must pass:
  - `node --test services/api/test/clientes.test.ts services/api/test/unidades.test.ts services/api/test/campanhas.test.ts` (banco descartável; não altera `todasaude`)
  - `services/api/node_modules/typescript/bin/tsc -p services/api --noEmit`
- Acceptance criteria covered: critérios 1 e 2 da fase #98 para clientes, unidades e campanhas (critérios 2, 3, 5 e 6 da spec do épico).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #98`.
