❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `services/autenticacao/src/aplicacao/contas.ts`, `services/autenticacao/src/adaptadores/http/sessoes.controller.ts`, `services/autenticacao/test/senhas.spec.ts`
Camada: back

# Task 2: Troca da senha temporária pelo dono da conta

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/73-agendar-consultas-na-recepcao/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 2 of 8. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui.

Premissas da spec em que esta task se apoia: o profissional não tem como trocar a própria senha temporária; CORS aceita `PUT` do app de atendimento.

## Scope

Seção *Primeiro acesso — `services/autenticacao`* da spec: `trocarSenhaTemporaria` e `PUT /v1/senha`, com as recusas na ordem da tabela.

Casos em `senhas.spec.ts`, com repositórios falsos em memória: as cinco recusas com status e mensagem, a precedência entre elas, o sucesso com as sessões da conta encerradas, a senha nova valendo e a temporária não, e a segunda troca com 409. Os casos passam pelo controller, para provar o status HTTP e não só a função.

Fora desta task: a tela de `/entrar` (task 5), a troca de senha a qualquer momento, limite de tentativas e `senha/redefinir`.

## Verification

Preparo, a partir da raiz da worktree. `pnpm` não está no PATH desta máquina: onde a spec escreve `pnpm`, use `npx -y pnpm@9.15.9`.

```bash
npx -y pnpm@9.15.9 install --frozen-lockfile
(cd services/autenticacao && npx prisma generate)   # sem isto o typecheck da autenticação falha
```

```bash
npx -y pnpm@9.15.9 --filter @todasaude/autenticacao test
npx -y pnpm@9.15.9 --filter @todasaude/autenticacao exec tsc --noEmit
```

Esta task não precisa de banco: os 5 casos atuais continuam verdes junto com os novos.

Acceptance criteria covered: 10 (lado do serviço).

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
