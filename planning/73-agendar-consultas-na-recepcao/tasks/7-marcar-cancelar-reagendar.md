❌ Status: Not Started
Onda: 5
Depende de: 4, 6
Toca: `apps/atendimento/app/agenda/modal-confirmacao.tsx`, `apps/atendimento/app/agenda/modal-detalhes.tsx`, `apps/atendimento/app/agenda/agenda.tsx`, `apps/atendimento/app/agenda/grade.tsx`, `apps/atendimento/app/globals.css`
Camada: front

# Task 7: Modais de marcar, detalhes, cancelar e reagendar

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/73-agendar-consultas-na-recepcao/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 7 of 8. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui.

Premissas da spec em que esta task se apoia: o evento do FullCalendar recebe foco e Enter o aciona; índice único parcial resolve a corrida; a branch roda em tela sem tocar o stack dev.

## Scope

De *Tela `/agenda`* da spec: `modal-confirmacao.tsx`, `modal-detalhes.tsx`, **Reagendar** (faixa, `Desistir`, o que fica travado enquanto ela existe) e a regra de título e foco de todo modal. Em `agenda.tsx`: ligar o acionamento da grade e o do cartão do paciente aos modais, recarregar agenda e próximas consultas depois de cada gravação, e limpar o reagendamento em `Trocar Paciente`.

Fora desta task: `app/agenda/expediente/` (task 8, na mesma onda), `eventos.ts`, o cliente HTTP e a API. Se faltar dado no contrato, é desvio.

## Verification

Preparo, a partir da raiz da worktree. `pnpm` não está no PATH desta máquina: onde a spec escreve `pnpm`, use `npx -y pnpm@9.15.9`.

```bash
npx -y pnpm@9.15.9 install --frozen-lockfile
(cd services/autenticacao && npx prisma generate)   # sem isto o typecheck da autenticação falha
```

```bash
node --test apps/atendimento/test/agenda.test.ts
npx -y pnpm@9.15.9 --filter @todasaude/atendimento exec tsc --noEmit
(cd apps/atendimento && npx next build)
```

Verificação em tela: suba os três processos do "Roteiro em tela" da spec, na ordem de lá, trocando o que é compartilhado para não bater em outra task nem no stack dev: banco `todasaude_card73_t7`, `REDIS_URL` na base `7`, autenticação na porta `4127`, API na `4117`, tela na `3117`. Chrome com perfil temporário e `--disable-web-security`. Comece com `dropdb --if-exists` do banco desta task e `createdb`: o `db push` exige banco vazio, e só pode rodar contra ele. Se uma porta da task já estiver ocupada, descubra de quem é antes de qualquer coisa; só encerre processo desta task. Prints ficam fora da árvore do repositório e o caminho vai no resumo. No fim, encerre só os processos que esta task abriu (por PID), apague o banco e as chaves `sess*` da base `7`.

Passos: 1 e 2 do roteiro; expediente criado pela API; 4 a 8. Com a API lenta, simulada no Chrome por interceptação: durante uma marcação de 3 segundos o botão mostra `Agendando…`, fica desabilitado e Esc não fecha. Com a resposta perdida depois de gravar: a tela mostra a mensagem de conferir a agenda, e confirmar de novo não cria segunda consulta (confira por SQL). Reagendar para horário tomado por outra aba: 409 na tela e a consulta antiga ainda marcada. No fim, as duas consultas SQL do item 4 da *Verificação pós-deploy* devolvem zero.

Acceptance criteria covered: 6, 7, 8 e 9 (tela).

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
