❌ Status: Not Started
Onda: 2
Depende de: 1
Toca: `services/api/src/atendimento/equipe.ts`, `services/api/src/atendimento/esquemas.ts`, `services/api/src/atendimento/pacientes.ts`, `services/api/src/atendimento/agenda.ts`, `services/api/src/atendimento/atendimento.controller.ts`, `services/api/src/app.module.ts`, `services/api/test/agenda.test.ts`
Camada: back

# Task 3: Guarda da equipe, pacientes, expediente e bloqueios

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/73-agendar-consultas-na-recepcao/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 3 of 8. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui.

Premissas da spec em que esta task se apoia: a API não tem rota `/atendimento/*`; CPF repetido vai para o log do PostgreSQL, e `on conflict do nothing` evita; a 008 aplica sem erro.

## Scope

Seções da spec: *Guarda*; *Pacientes* inteira; de *Agenda e configuração*, o que é **Rastro**, **Lista de profissionais**, **Gravações**, **Expediente**, **Bloqueio** e **Remover bloqueio**; `carregarEsquemasAgenda` (em *Contratos*).

Oito das doze rotas da tabela *Rotas*: `GET profissionais`, `POST pacientes/busca`, `POST pacientes`, `GET pacientes/:id/agendamentos`, `GET` e `PUT profissionais/:id/expediente`, `POST profissionais/:id/bloqueios` e `DELETE bloqueios/:id`. O controller nasce aqui e entra em `app.module.ts`.

A task 4 reutiliza deste módulo: a guarda, a trava por profissional, a regra de "profissional visível" e "agendável" e o `select` que monta `Agendamento`. Exporte-os; não os repita.

A busca importa `dobra` de `services/api/src/texto.ts` (task 1); de `unidade.service.ts` vem só o escape de `\`, `%` e `_`. No Nest o `POST` responde 201 se nada for dito: a busca responde 200.

Casos em `agenda.test.ts` (*Plano de testes*), com as consultas marcadas inseridas por SQL, porque a rota de marcar só chega na task 4:
- critérios 1 e 2 inteiros, exceto o vínculo, que a task 1 já provou. Os casos de acesso percorrem uma lista de operações; a task 4 acrescenta as quatro dela à mesma lista;
- critério 3 inteiro; critério 4 inteiro;
- do critério 8, as próximas consultas do paciente; do critério 2, a auditoria dessa leitura.

Fora desta task: `GET profissionais/:id/agenda`, marcar, cancelar e reagendar (task 4); o cliente HTTP e as telas.

## Verification

Preparo, a partir da raiz da worktree. `pnpm` não está no PATH desta máquina: onde a spec escreve `pnpm`, use `npx -y pnpm@9.15.9`.

```bash
npx -y pnpm@9.15.9 install --frozen-lockfile
(cd services/autenticacao && npx prisma generate)   # sem isto o typecheck da autenticação falha
```

O banco desta task é `todasaude_card73_t3`, no lugar do `todasaude_card73` do plano de testes: outra task pode estar usando aquele nome agora. Nunca use o banco `todasaude`.

```bash
docker exec todasaude-postgres dropdb -U todasaude --if-exists todasaude_card73_t3
docker exec todasaude-postgres createdb -U todasaude todasaude_card73_t3
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73_t3 node --test services/api/test/agenda.test.ts
npx -y pnpm@9.15.9 --filter @todasaude/api exec tsc --noEmit
(cd services/api && npx nest build)
docker exec todasaude-postgres dropdb -U todasaude todasaude_card73_t3
```

Confira também que nenhum CPF de teste aparece em `docker logs --since 10m todasaude-postgres` por causa do cadastro repetido.

Acceptance criteria covered: 1, 2, 3 e 4 (lado da API) e a leitura das próximas consultas do 8.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables
- [ ] Banco, processos e chaves de Redis criados por esta task apagados

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #73`.
