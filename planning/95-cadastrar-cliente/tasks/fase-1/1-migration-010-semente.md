✅ Status: Complete
Onda: 1
Depende de: —
Toca: `services/api/db/010_cliente.sql`, `services/api/db/010_cliente.down.sql`, `services/api/test/clientes-migracao.test.ts`, `services/api/test/banco-descartavel.ts`
Camada: back

# Task 1: Migration 010 e semente

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/96-modelo-semente-vinculo`), already checked out by the `implementar` step. The spec base is `origin/dev` `2580bc5`.

This is task 1 of 6. No earlier task is in the code. Task 2 runs in the same wave, in another worktree.

Premissas desta sessão, 21 dez 2026, banco `todasaude` e código de `origin/dev` `2580bc5`:
- `select to_regclass('public.cliente')` devolveu vazio. `usuario` tem `perfil` e não tem `cliente_id`.
- Contagens: `usuario` 0, `paciente` 0, `profissional` 0, `campanha` 37, `unidade` 45.
- Ficha de paciente ligada a usuário `admin`: 0. Paciente com `unidade_id` sem unidade: 0.
- `services/api/db` em `origin/dev` vai até `009_paciente_nome_mae.sql`. O migrador lê `services/api/db/*.sql` com `/^\d{3}_[a-z0-9_]+\.sql$/` e registra o nome depois do arquivo (`services/api/src/db/migrate.ts:7`, `:66-75`, `:134-137`).

## Scope

`## Implementation Details` / `### Modelo`: criar `010_cliente.sql` e `010_cliente.down.sql` como a spec descreve, e o teste `services/api/test/clientes-migracao.test.ts` do `## Plano de testes`.

Não altera insert de cadastro, contrato, tela, `GET /clientes`, login do gestor nem isolamento. Não aplica a 010 no banco vivo desta sessão.

Cria `services/api/test/banco-descartavel.ts`: abre um banco com sufixo aleatório, devolve a URL e apaga o banco no fim. Antes do `drop database`, encerra as conexões desse banco e espera a saída do processo da API que a suíte tiver subido. A task 3 e a task 6 usam esse helper. Enquanto a 010 estiver na branch, nenhuma suíte antiga roda contra o banco `todasaude`. O padrão atual dessas suítes, sem `DATABASE_URL`, é esse banco, e `migrar` registraria a 010 antes do deploy.

## Verification

- Command that must pass: `node --test services/api/test/clientes-migracao.test.ts` a partir da raiz do repositório, com o Postgres do compose.
- Acceptance criteria covered: critério 1 da fase #96 (a 010, a semente e o vínculo do dado que o teste monta).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order.
3. Flip the first line of this file to `✅ Status: Complete` — before the commit.
4. Commit from the worktree root, message ending with the trailer `Card: #96`.
