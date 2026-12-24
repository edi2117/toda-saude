❌ Status: Not Started
Onda: 5
Depende de: 4, 5
Toca: `services/api/src/auth/autenticacao.ts`, `services/api/src/auth/portas.ts`, `services/api/test/atendimento-senha.test.ts`, `services/api/test/pedidos-senha.test.ts`, `services/api/src/app.module.ts`, `services/api/test/clientes-isolamento.test.ts`
Camada: back

# Task 6: Trazer o #104 da dev e manter o prazo em todos os fetch

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/40-esqueci-senha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (`feat/40-esqueci-senha-dev`), already checked out by the `implementar` step.

This is task 6 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. É a única desta onda.

Premissas em que esta task se apoia (`## Premissas medidas` da spec e medição do planejamento em 24 dez 2026):
- Premissa "O profissional ainda não tem rota para trocar a senha na `dev`". Em 24 dez 2026, `git grep -n 'atendimento/senha' origin/dev -- services/api/src` não devolve nada.
- O contrato do #104 (`planning/104-estacao-atendimento/spec.md`, branch `feat/104-estacao-atendimento`) dá prazo opcional a `definirSenhaDefinitiva`, `pedir` e `lerUsuario`, deixa `enviar` sem prazo, e o teste dele, `atendimento-senha.test.ts`, afirma que sem o argumento não há `signal`. Este card exige `signal` em todo `fetch` do arquivo, por decisão já fechada.

Sem `node_modules` na worktree, rode `pnpm install --frozen-lockfile` na raiz antes de tudo.

## Scope

**Portão, antes de qualquer edição.** `git fetch origin dev`. A rota `PUT /atendimento/senha` (o `git grep` acima) e `apps/atendimento/app/entrar/primeira-senha/` têm de existir em `origin/dev`. Faltando um dos dois, não faça nada e feche com `PARADA caso=c: o #104 ainda não está na dev`.

1. `git merge --no-ff origin/dev`, num commit próprio com o trailer `Card: #40`, antes das edições. Conflitos esperados: `services/api/src/auth/autenticacao.ts`, `services/api/src/app.module.ts` e `services/api/test/clientes-isolamento.test.ts`. Ficam os dois lados: os dois controllers, e as rotas dos dois cards na varredura. `app.module.ts` e `clientes-isolamento.test.ts` só mudam nesse commit de merge. Conflito em outro arquivo cuja solução não seja manter os dois lados → pare.
2. Seção `### Timeout em services/api/src/auth/autenticacao.ts` da spec, sobre o código que veio: prazo passado pelo #104 fica como está; chamada sem prazo usa 10 s, com o padrão na assinatura (`prazoMs = 10_000`), porque a varredura do #104 procura o texto `AbortSignal.timeout(prazoMs)`; `enviar` usa 10 s fixos. `PUT /gestao/senha` continua chamando com dois argumentos. Nenhum `fetch` do arquivo fica sem `signal`.
3. Em `atendimento-senha.test.ts`, mudar só as asserções que exigem ausência de `signal` ou de `AbortSignal`: passam a exigir o prazo padrão de 10 s. As demais ficam intactas. Se o #104 tiver chegado sem essas asserções, o arquivo não muda.
4. A varredura de `pedidos-senha.test.ts` sobre os `fetch` continua verde. Ajuste-a só se o formato do código do #104 a quebrar, sem afrouxar a regra.

Fora: telas do atendimento (task 7), a lógica de `PUT /atendimento/senha`.

## Verification

- Commands that must pass, a partir da raiz:
  - `node --test services/api/test/*.test.ts`
  - `npm --prefix services/autenticacao test`
  - `node --test apps/gestao/test/*.test.ts apps/atendimento/test/*.test.ts`
  - `services/api/node_modules/typescript/bin/tsc -p services/api --noEmit --pretty false --incremental false`
  - `apps/gestao/node_modules/typescript/bin/tsc -p apps/gestao --noEmit --pretty false --incremental false`
  - `apps/atendimento/node_modules/typescript/bin/tsc -p apps/atendimento --noEmit --pretty false --incremental false`
- Acceptance criteria covered: pré-requisito do C3 (rota e tela de primeira senha na branch) e o prazo do plano de testes.
- Falha conhecida: `services/api/test/clientes.test.ts` já falha em `origin/dev` `003d145` antes deste card: o `after` (linha 307) exige que o banco `todasaude` local não tenha a `010_cliente.sql`, e ele já tem. Os 11 casos passam; só esse gancho falha. É a única falha admitida na suíte inteira. Não a corrija aqui.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #40`.
