❌ Status: Not Started
Onda: 4
Depende de: 3, 4, 5
Toca: `packages/api-client/src/atendimento.ts`, `packages/api-client/src/profissionais.ts`, `packages/api-client/src/index.ts`, `apps/atendimento/app/agenda/page.tsx`, `apps/atendimento/app/agenda/agenda.tsx`, `apps/atendimento/app/agenda/busca-paciente.tsx`, `apps/atendimento/app/agenda/cadastro-rapido.tsx`, `apps/atendimento/app/agenda/grade.tsx`, `apps/atendimento/app/agenda/eventos.ts`, `apps/atendimento/app/globals.css`, `apps/atendimento/test/agenda.test.ts`
Camada: front

# Task 6: Cliente HTTP, paciente fixado, filtros e grade em `/agenda`

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/73-agendar-consultas-na-recepcao/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 6 of 8. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui.

Premissas da spec em que esta task se apoia: FullCalendar 6 em React 19, com `timeZone="UTC"`, foco e Enter no evento; a branch roda em tela sem tocar o stack dev.

## Scope

Seções da spec:
- *Cliente — `packages/api-client/src/atendimento.ts`*: os tipos, as doze funções, `pedir` exportada e com o `JSON.parse` protegido.
- *Tela `/agenda`*: a casca, a regra de sessão (401, 403, autenticação fora), o cabeçalho, `busca-paciente.tsx`, `cadastro-rapido.tsx`, o cartão do paciente com as próximas consultas, os filtros, `grade.tsx` e `eventos.ts`.

A grade expõe o acionamento de um horário livre e de um ocupado para quem a usa, por mouse e teclado; o que abre a partir daí é da task 7. Acionar uma consulta no cartão, aqui, só escolhe o profissional nos filtros. Nada na tela deve prometer ação que ainda não existe.

`eventos.ts` importa de `@todasaude/api-client` só com `import type`: o teste roda com `node --test`, sem empacotador.

Testes em `apps/atendimento/test/agenda.test.ts`: os do *Plano de testes* para `eventosDaAgenda`, `formatarCpf` e `formatarMomento`.

Fora desta task: `modal-confirmacao.tsx`, `modal-detalhes.tsx`, cancelar e reagendar (task 7); `app/agenda/expediente/` (task 8), cujo link responde 404 até ela entrar; qualquer mudança na API.

## Verification

Preparo, a partir da raiz da worktree. `pnpm` não está no PATH desta máquina: onde a spec escreve `pnpm`, use `npx -y pnpm@9.15.9`.

```bash
npx -y pnpm@9.15.9 install --frozen-lockfile
(cd services/autenticacao && npx prisma generate)   # sem isto o typecheck da autenticação falha
```

```bash
node --test apps/atendimento/test/agenda.test.ts
npx -y pnpm@9.15.9 --filter @todasaude/atendimento exec tsc --noEmit
npx -y pnpm@9.15.9 --filter @todasaude/gestao exec tsc --noEmit      # o cliente é compartilhado
(cd apps/atendimento && npx next build)
```

Verificação em tela: suba os três processos do "Roteiro em tela" da spec, na ordem de lá, trocando o que é compartilhado para não bater em outra task nem no stack dev: banco `todasaude_card73_t6`, `REDIS_URL` na base `6`, autenticação na porta `4126`, API na `4116`, tela na `3116`. Chrome com perfil temporário e `--disable-web-security`. Comece com `dropdb --if-exists` do banco desta task e `createdb`: o `db push` exige banco vazio, e só pode rodar contra ele. Se uma porta da task já estiver ocupada, descubra de quem é antes de qualquer coisa; só encerre processo desta task. Prints ficam fora da árvore do repositório e o caminho vai no resumo. No fim, encerre só os processos que esta task abriu (por PID), apague o banco e as chaves `sess*` da base `6`.

Passos: 1 e 2 do roteiro; expediente, bloqueio e algumas consultas criados pela API; 4, 5 (sem marcar) e 8. Com a API lenta, simulada no Chrome por interceptação: a resposta atrasada de uma busca e de uma semana anterior é ignorada, e a busca não sai com menos de 3 caracteres nem antes dos 300 ms. Com a API fora: a busca e a grade mostram a falha e `Tentar novamente`, e a grade anterior continua na tela. Com só a autenticação fora: nada se perde e o token fica. Confira que nenhum dado do paciente foi para a URL, `sessionStorage` ou `localStorage`.

Acceptance criteria covered: 1, 3 e 5 (tela).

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
