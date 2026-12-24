❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `services/api/db/011_pedido_senha.sql`, `services/api/db/011_pedido_senha.down.sql`, `services/api/src/origem.ts`, `services/api/src/main.ts`, `services/api/docker-compose.yml`, `services/api/src/auth/autenticacao.ts`, `services/api/test/pedidos-senha.test.ts`
Camada: back

# Task 1: API — migration 011, origem, trust proxy e prazo nos fetch

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/40-esqueci-senha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (`feat/40-esqueci-senha-dev`), already checked out by the `implementar` step.

This is task 1 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. É a única desta onda.

Premissas em que esta task se apoia (`## Premissas medidas` da spec e medição do planejamento em 24 dez 2026):
- Premissas "O migrador descobre a 011 e ignora o `.down.sql`", "O SQL da 011 é válido e o índice de limpeza é usado" e "O IP que a API vê na dev é o gateway do Docker".
- `autenticacao.ts` tem três `fetch` e nenhum `signal`. `pedir` lê `resposta.json()` e `enviar` lê `resposta.text()` fora do `try`: o sinal também aborta a leitura do corpo.
- Nenhuma migration `011_*` existe na `dev` nem nas branches #73, #85 e #104.

Sem `node_modules` na worktree, rode `pnpm install --frozen-lockfile` na raiz antes de tudo.

## Scope

Seções da spec: `### Migration`, `### Origem e proxy`, `### Timeout em services/api/src/auth/autenticacao.ts`.

- Migration e down, como na spec. `migrate.ts` não muda.
- `origem.ts`, `main.ts` e `API_TRUST_PROXY` no compose.
- Prazo nos três `fetch`. O resultado que a spec pede, 502, vale também quando o prazo estoura na leitura do corpo: em `pedir` e `enviar`, essa leitura cai na mesma mensagem 502 da função. `verificarToken` continua devolvendo `null`.
- Criar `services/api/test/pedidos-senha.test.ts` só com os itens "Migration" e "Timeout e proxy" do `## Plano de testes` e os casos de `normalizarOrigem` e `lerTrustProxy` do C1. As tasks 2, 3 e 4 acrescentam casos ao mesmo arquivo: deixe o banco descartável no `before`/`after` do arquivo.

Fora: serviço, controller e rotas de pedido; `eu.ts`; `services/autenticacao`; prazo diferente por chamada, que é assunto da task 6.

## Verification

- Commands that must pass, a partir da raiz:
  - `node --test services/api/test/pedidos-senha.test.ts services/api/test/clientes-migracao.test.ts services/api/test/clientes-guard.test.ts services/api/test/profissionais.test.ts`
  - `services/api/node_modules/typescript/bin/tsc -p services/api --noEmit --pretty false --incremental false`
- Acceptance criteria covered: base de C1 (origem e limite) e de C2 (tabelas); prazo e proxy do plano de testes.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #40`.
