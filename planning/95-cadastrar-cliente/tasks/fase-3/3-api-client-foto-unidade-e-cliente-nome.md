❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `packages/api-client/src/unidades.ts`, `packages/api-client/src/campanhas.ts`, `packages/api-client/src/profissionais.ts`, `packages/api-client/src/usuarios.ts`, `packages/api-client/src/index.ts`
Camada: front

# Task 3: Api-client — foto autenticada de unidade e clienteId/clienteNome

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/98-login-gestor-e-isolamento`), already checked out by the `implementar` step. The base is `origin/dev` (`feff2b2` ou sucessor em `dev`).

This is task 3 of 8. No earlier task is required. Tasks 1 e 2 correm na mesma onda em outras worktrees e não estão aqui.

Premissas medidas em 23 dez 2026 contra `origin/dev` (`feff2b2`):
- `packages/api-client/src/unidades.ts` já tem `clienteId` e `clienteNome` em `Unidade`, mas não exporta leitura autenticada da foto (`GET /unidades/:id/foto`).
- `packages/api-client/src/pacientes.ts` (`baixarFotoPaciente`) e `packages/api-client/src/clientes.ts` (`baixarFotoCliente`) já implementam o padrão autenticado de download de blob com `Authorization: Bearer`.
- `packages/api-client/src/campanhas.ts` (`Campanha`), `packages/api-client/src/profissionais.ts` (`ResumoProfissional`) e `packages/api-client/src/usuarios.ts` (`UsuarioLista`) ainda não têm `clienteId` e `clienteNome`.

## Scope

Atualizações de `@todasaude/api-client` listadas em `## File Change Summary` para a Fase 3:
- `unidades.ts` e `index.ts`: adicionar e exportar `baixarFotoUnidade` (mesmo padrão autenticado de `baixarFotoPaciente`/`baixarFotoCliente`, chamando `GET /unidades/:id/foto` com `Authorization: Bearer`).
- `campanhas.ts`: acrescentar `clienteId: string` e `clienteNome: string` em `Campanha`.
- `profissionais.ts`: acrescentar `clienteId: string` e `clienteNome: string` em `ResumoProfissional` (herdado por `FichaProfissional`).
- `usuarios.ts`: acrescentar `clienteId: string | null` e `clienteNome: string | null` em `UsuarioLista`.

Fora: rotas da API e telas em `apps/gestao`.

## Verification

- Commands that must pass:
  - `apps/gestao/node_modules/typescript/bin/tsc -p apps/gestao --noEmit --pretty false --incremental false`
  - `node --test apps/gestao/test/campanhas.test.ts apps/gestao/test/clientes.test.ts`
- Acceptance criteria covered: suporte de cliente HTTP para foto autenticada de unidade (critério 2) e coluna Cliente nas listas do admin (critério 3 da fase #98).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #98`.
