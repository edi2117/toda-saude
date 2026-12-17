❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `services/api/db/008_agenda.sql`, `services/api/src/texto.ts`, `services/api/src/profissionais/unidade.ts`, `services/api/src/profissionais/criar.ts`, `services/api/src/profissionais/profissionais.service.ts`, `services/api/src/atendimento/horarios.ts`, `packages/contracts/src/agenda.ts`, `packages/contracts/src/profissional.ts`, `packages/contracts/src/index.ts`, `services/api/test/agenda.test.ts`, `services/api/test/profissionais.test.ts`
Camada: back

# Task 1: Banco, vínculo com a unidade, contratos e cálculo de horários

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/73-agendar-consultas-na-recepcao/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 1 of 8. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui.

Premissas da spec em que esta task se apoia: `paciente` exige cinco colunas que o cadastro rápido não pede; `profissional.unidade` é texto livre; o nome da unidade casa sem ambiguidade; a 008 aplica duas vezes, em banco vazio e no schema do dev; a 007 da #70 convive com a 008.

## Scope

Seções da spec:
- *Banco — `services/api/db/008_agenda.sql`*: o SQL exato de lá, sem retoque.
- *Vínculo do profissional com a unidade*: `texto.ts`, `profissionais/unidade.ts`, e a gravação e auditoria de `unidade_id` em `criarProfissional` e `atualizarProfissional`.
- *Contratos — `packages/contracts/src/agenda.ts`*: os seis esquemas, as três funções que `profissional.ts` passa a exportar e o reexport.
- *Horários — `services/api/src/atendimento/horarios.ts`*: as três funções puras.

A linha de auditoria de `unidadeId` entra com o mesmo `cliente` e antes do `commit`, na criação e na edição: é ela que registra quem passou a ver os pacientes da unidade, e o padrão atual desses dois arquivos audita depois do `commit`. As demais auditorias ficam como estão.

Em `services/api/test/profissionais.test.ts`, só a asserção que exige uma única linha de auditoria na criação (hoje nas linhas 321-326) passa a contar a linha de criação (`acao = 'criar' and campo is null`): com uma `UBS Centro` no banco, o vínculo grava outra.

Cria `services/api/test/agenda.test.ts` com a preparação descrita no *Plano de testes* (portas falsas, `migrar` no `before`, a recusa de rodar sem `DATABASE_URL` ou no banco `todasaude`, prefixo e limpeza). As tasks 3 e 4 acrescentam casos neste arquivo: deixe as contas e fichas de apoio em funções reutilizáveis. Casos desta task:
- do critério 2: criar e editar profissional gravam o vínculo; nome ambíguo ou inexistente grava nulo; ficha sem vínculo é resolvida ao salvar; renomear a unidade não muda o vínculo; toda mudança é auditada, e se a auditoria do vínculo falha o vínculo não fica gravado; `unidadeId` não sai na resposta;
- do critério 5: todos os de `horarios.ts`, com `motivoDeRecusa`;
- dos contratos: a mensagem exata de cada recusa dos seis esquemas, incluindo intervalos que encostam e lista vazia, que são aceitos.

Fora desta task: qualquer rota, a guarda, o serviço de autenticação, o cliente HTTP e as telas.

## Verification

Preparo, a partir da raiz da worktree. `pnpm` não está no PATH desta máquina: onde a spec escreve `pnpm`, use `npx -y pnpm@9.15.9`.

```bash
npx -y pnpm@9.15.9 install --frozen-lockfile
(cd services/autenticacao && npx prisma generate)   # sem isto o typecheck da autenticação falha
```

O banco desta task é `todasaude_card73_t1`, no lugar do `todasaude_card73` do plano de testes: outra task pode estar usando aquele nome agora. Nunca use o banco `todasaude`.

```bash
docker exec todasaude-postgres dropdb -U todasaude --if-exists todasaude_card73_t1
docker exec todasaude-postgres createdb -U todasaude todasaude_card73_t1
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73_t1 node --test services/api/test/agenda.test.ts
# regressão, nesta ordem (na base: 16, 8, 6 e 11 casos verdes)
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73_t1 node --test services/api/test/profissionais.test.ts
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73_t1 node --test services/api/test/profissionais-contrato.test.ts
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73_t1 node --test services/api/test/profissionais-foto.test.ts
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73_t1 node --test services/api/test/unidades.test.ts
npx -y pnpm@9.15.9 --filter @todasaude/api exec tsc --noEmit
# a API carrega os contratos em tempo de execução: o tsc dela não os confere
(cd packages/contracts && ../../services/api/node_modules/.bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module esnext --moduleResolution bundler --allowImportingTsExtensions src/index.ts)
docker exec todasaude-postgres dropdb -U todasaude todasaude_card73_t1
```

Acceptance criteria covered: 2 (só o vínculo), 5 (só o cálculo dos horários) e a base de 3, 4, 6 e 9.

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
