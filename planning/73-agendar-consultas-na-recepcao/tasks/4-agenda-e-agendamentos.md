❌ Status: Not Started
Onda: 3
Depende de: 1, 2, 3
Toca: `services/api/src/atendimento/agenda.ts`, `services/api/src/atendimento/agendamentos.ts`, `services/api/src/atendimento/atendimento.controller.ts`, `services/api/test/agenda.test.ts`
Camada: back

# Task 4: Agenda do período, marcar, cancelar e reagendar

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/73-agendar-consultas-na-recepcao/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 4 of 8. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui.

Premissas da spec em que esta task se apoia: índice único parcial resolve a corrida; reagendar para horário ocupado não perde o antigo.

## Scope

Seções da spec: de *Agenda e configuração*, o item **Agenda** e o rastro dessa leitura; *Agendamentos* inteira (tabela de recusas, **Repetir depois de resposta perdida**, **Cancelar** e **Reagendar**).

As quatro rotas que faltam da tabela *Rotas*: `GET profissionais/:id/agenda`, `POST agendamentos`, `POST agendamentos/:id/cancelar` e `POST agendamentos/:id/reagendar`. Cancelar responde 200, não o 201 padrão do Nest.

Casos em `agenda.test.ts` (*Plano de testes*):
- as quatro operações entram na lista dos casos de acesso do critério 2, que passa a cobrir as doze;
- do critério 5, os da rota da agenda: período de 32 dias e consulta em outra unidade; e a auditoria da leitura;
- critérios 6, 7, 8 e 9 inteiros. As corridas usam conexões simultâneas de verdade (`Promise.allSettled` sobre o pool), não chamadas em sequência: duas marcações, marcação contra bloqueio. Inclua dois reagendamentos cruzados em paralelo: nenhum erro fora dos 409 da tabela e nenhuma consulta perdida.

Fora desta task: mudar a guarda, pacientes, expediente ou bloqueio entregues pela task 3; o cliente HTTP e as telas.

## Verification

Preparo, a partir da raiz da worktree. `pnpm` não está no PATH desta máquina: onde a spec escreve `pnpm`, use `npx -y pnpm@9.15.9`.

```bash
npx -y pnpm@9.15.9 install --frozen-lockfile
(cd services/autenticacao && npx prisma generate)   # sem isto o typecheck da autenticação falha
```

O banco desta task é `todasaude_card73_t4`, no lugar do `todasaude_card73` do plano de testes: outra task pode estar usando aquele nome agora. Nunca use o banco `todasaude`.

```bash
docker exec todasaude-postgres dropdb -U todasaude --if-exists todasaude_card73_t4
docker exec todasaude-postgres createdb -U todasaude todasaude_card73_t4
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73_t4 node --test services/api/test/agenda.test.ts
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73_t4 node --test services/api/test/profissionais.test.ts
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73_t4 node --test services/api/test/profissionais-contrato.test.ts
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73_t4 node --test services/api/test/profissionais-foto.test.ts
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73_t4 node --test services/api/test/unidades.test.ts
npx -y pnpm@9.15.9 --filter @todasaude/api exec tsc --noEmit
(cd services/api && npx nest build)
```

Os testes chamam o serviço, não o controller, e o cliente HTTP aceita qualquer 2xx: o status e o cabeçalho só são provados aqui. Recrie o banco vazio (`dropdb --if-exists` e `createdb`) e suba a autenticação e depois a API, na ordem e com os comandos 1 e 2 do "Roteiro em tela" da spec, com banco `todasaude_card73_t4`, `REDIS_URL` na base `4`, autenticação na porta `4124` e API na `4114`. Crie unidade e profissional pela gestão, defina a senha por `PUT /v1/senha` (task 2) e chame `GET /eu` para ativar a conta. Então, por `curl`, para cada uma das doze rotas: sem token, 401; com o profissional ativo, o status de sucesso da tabela *Rotas*; e, nos `GET`, `Cache-Control: no-store`. A saída vai no resumo. No fim, encerre os dois processos por PID, apague o banco e as chaves `sess*` da base `4`.

Acceptance criteria covered: 5, 6, 7, 8 e 9 (lado da API) e o fechamento do 2.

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
