❌ Status: Not Started
Onda: 2
Depende de: 1, 2
Toca: `apps/gestao/app/cadastros/pacientes/shell-administracao.tsx`, `apps/gestao/app/cadastros/clientes/`, `apps/gestao/test/clientes.test.ts`
Camada: front

# Task 3: Menu e telas do admin

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/97-cadastro-e-telas-de-cliente`), already checked out by the `implementar` step.

This is task 3 of 3. Tasks 1 and 2 are already in the codebase.

Premissas desta sessão, 21 dez 2026, código de `origin/dev` `859ee3b`:
- `apps/gestao/app/cadastros/pacientes/shell-administracao.tsx` lista Profissional, Pacientes, Campanhas, Protocolos e Unidades — sem Clientes.
- Não existe `apps/gestao/app/cadastros/clientes/`.
- `apps/gestao/test/clientes.test.ts` cobre o select de `clienteId` nos outros cadastros (fase 1); não cobre menu nem telas de cliente.
- Unidade (`apps/gestao/app/cadastros/unidades/`) é o espelho de lista / novo / ficha com foto.
- Menu e consulta do gestor ficam na fase 3 (#98).

## Scope

`### Telas`, só o que a fase 2 fecha para o admin:
- menu lateral: Clientes com Lista e Novo (só o caminho do admin; não acrescenta o ramo do gestor);
- `apps/gestao/app/cadastros/clientes/` — lista, cadastro novo e ficha com edição e troca de foto;
- a foto na UI usa o download autenticado do api-client (a rota de foto exige sessão);
- `apps/gestao/test/clientes.test.ts` ganha os casos desta fase: menu do admin com Lista e Novo; páginas de lista, novo e ficha. Os casos da fase 1 (select de `clienteId` nos outros formulários) permanecem.

Fora: menu/ficha do gestor, login `gestao_unidade`, primeira senha, coluna Cliente nas outras listas (já da fase 1 ou da 3 conforme a spec), isolamento.

## Verification

- Command that must pass: `node --test apps/gestao/test/clientes.test.ts` e `apps/gestao/node_modules/typescript/bin/tsc -p apps/gestao --noEmit --pretty false --incremental false`, a partir da raiz do repositório.
- Acceptance criteria covered: critérios 1–2 da fase #97, no caminho da gestão.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order.
3. Flip the first line of this file to `✅ Status: Complete` — before the commit.
4. Commit from the worktree root, message ending with the trailer `Card: #97`.
