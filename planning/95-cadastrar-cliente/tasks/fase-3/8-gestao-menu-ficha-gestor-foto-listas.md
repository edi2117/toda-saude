❌ Status: Not Started
Onda: 3
Depende de: 3, 4, 5, 6
Toca: `apps/gestao/app/cadastros/pacientes/shell-administracao.tsx`, `apps/gestao/app/cadastros/clientes/[id]/page.tsx`, `apps/gestao/app/cadastros/unidades/page.tsx`, `apps/gestao/app/cadastros/unidades/[id]/page.tsx`, `apps/gestao/app/cadastros/unidades/novo/page.tsx`, `apps/gestao/app/cadastros/pacientes/page.tsx`, `apps/gestao/app/cadastros/pacientes/novo/page.tsx`, `apps/gestao/app/cadastros/pacientes/[id]/page.tsx`, `apps/gestao/app/cadastros/profissionais/page.tsx`, `apps/gestao/app/cadastros/profissionais/novo/page.tsx`, `apps/gestao/app/cadastros/campanhas/page.tsx`, `apps/gestao/app/cadastros/campanhas/novo/page.tsx`, `apps/gestao/components/lista-campanhas.tsx`, `apps/gestao/test/clientes.test.ts`, `apps/gestao/test/campanhas.test.ts`
Camada: front

# Task 8: Gestão — menu e ficha do gestor, foto de unidade, formulários e coluna Cliente

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/98-login-gestor-e-isolamento`), already checked out by the `implementar` step. The base is `origin/dev` (`feff2b2` ou sucessor em `dev`).

This is task 8 of 8. Tasks 3 (`baixarFotoUnidade` e `clienteId`/`clienteNome` no `api-client`), 4, 5 (API com isolamento e `clienteNome`) e 6 (`UsuarioSessao` com `perfil`/`clienteId`, login e primeira senha) já estão no código. Task 7 corre nesta mesma onda em outra worktree e não está aqui.

Premissas medidas em 23 dez 2026 contra `origin/dev` (`feff2b2`):
- `shell-administracao.tsx` mostra `Clientes` (Lista e Novo) fixo para todos os perfis.
- `apps/gestao/app/cadastros/clientes/[id]/page.tsx` sempre renderiza edição e troca de foto.
- `apps/gestao/app/cadastros/unidades/page.tsx` e `[id]/page.tsx` ainda carregam `/unidades/:id/foto` em `<img src>` sem token.
- `pacientes/formulario.tsx:261` e `profissionais/formulario.tsx:247` já ocultam o select de cliente quando `clientes` é omitido; os quatro `novo/page.tsx` (pacientes, profissionais, unidades, campanhas) sempre buscam clientes e exibem o select.
- Nenhuma das 4 listas (`pacientes/page.tsx`, `profissionais/page.tsx`, `unidades/page.tsx`, `components/lista-campanhas.tsx`) exibe a coluna `Cliente` para admin.
- `profissionais/novo/page.tsx` exibe apenas `http://localhost:3012/entrar` na tela de senha temporária, sem `/entrar/esqueci`.
- `apps/gestao/test/campanhas.test.ts:45` verifica a renderização de `<ListaCampanhas>` em `campanhas/page.tsx`.

## Scope

Telas internas da gestão e testes correspondentes em `### Telas`, `### Cadastros existentes` e `## Plano de testes`:
- `shell-administracao.tsx`: ler sessão/perfil (`garantirUsuarioDaSessao`); admin vê `Clientes` com `Lista` e `Novo`; gestor vê `Clientes` apontando direto para `/cadastros/clientes/${clienteId}` (consulta do próprio cliente), sem `Novo`.
- `clientes/[id]/page.tsx`: para gestor, renderizar ficha em modo só-leitura (sem botão salvar e sem troca de foto).
- `unidades/page.tsx` e `unidades/[id]/page.tsx`: substituir `<img src>` sem token por download autenticado via `baixarFotoUnidade` + `URL.createObjectURL` com revogação ao desmontar ou trocar de página (no padrão da lista de pacientes).
- Formulários de criação (`pacientes/novo/page.tsx`, `profissionais/novo/page.tsx`, `unidades/novo/page.tsx`, `campanhas/novo/page.tsx`) e `pacientes/[id]/page.tsx`: aguardar `garantirUsuarioDaSessao()` antes de buscar `listarClientes` ou exibir o select; para gestor, não buscar `listarClientes`, ocultar o select de cliente e não enviar `clienteId`; em `pacientes/novo/page.tsx`, quando `perfil === "gestor"`, exibir diretamente as unidades devolvidas por `GET /unidades` (evitando filtrar com `unidadesDoCliente(unidades, "")` antes de resolver o perfil); para admin, manter o filtro por cliente e limpeza de `unidadeId` ao trocar cliente.
- `profissionais/novo/page.tsx`: na tela de senha temporária do profissional, exibir também `/entrar/esqueci` e a frase `Para definir a senha, abra /entrar/esqueci na gestão.`, mantendo o endereço do atendimento.
- Listas de `pacientes/page.tsx`, `profissionais/page.tsx`, `unidades/page.tsx` e `campanhas/page.tsx` + `components/lista-campanhas.tsx`: mostrar coluna `Cliente` (com `clienteNome`) para admin (atenção a `apps/gestao/test/campanhas.test.ts:45` e `:93` sobre `<ListaCampanhas>` e `TODAS_AS_COLUNAS` — preservar ou atualizar o teste de forma consistente).
- `apps/gestao/test/clientes.test.ts`: adicionar todos os casos da Fase 3 listados em `## Plano de testes` (tela da senha temporária do profissional com `/entrar/esqueci`, menu admin vs gestor, select de cliente só para admin, login com `gestao_unidade`, `/eu` antes de `POST /v1/auth/validar`, `UPDATE_PASSWORD` → `/entrar/primeira-senha`, primeiro login admin, ficha só-leitura do gestor, `/entrar` sem link `Esqueci a senha` e com a frase nova).

Fora: `services/api`, `services/autenticacao`, `packages/api-client`, telas de `/entrar` e `/entrar/primeira-senha` (Task 6).

## Verification

- Commands that must pass:
  - `node --test apps/gestao/test/clientes.test.ts apps/gestao/test/site-publico.test.ts apps/gestao/test/campanhas.test.ts apps/gestao/test/administracao.test.ts`
  - `apps/gestao/node_modules/typescript/bin/tsc -p apps/gestao --noEmit --pretty false --incremental false`
- Acceptance criteria covered: critérios 1, 2 e 3 da fase #98 (critérios 2, 3, 6, 8, 9, 10 e 11 da spec do épico).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #98`.
