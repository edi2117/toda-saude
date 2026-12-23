❌ Status: Not Started
Onda: 2
Depende de: 2
Toca: `services/api/src/pacientes/`, `services/api/src/profissionais/`, `services/api/src/usuarios/`, `services/api/test/pacientes.test.ts`, `services/api/test/profissionais.test.ts`, `services/api/test/profissionais-foto.test.ts`
Camada: back

# Task 5: API — isolamento em pacientes, profissionais, CBO e usuários

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/98-login-gestor-e-isolamento`), already checked out by the `implementar` step. The base is `origin/dev` (`feff2b2` ou sucessor em `dev`).

This is task 5 of 8. Task 2 (`AtorGestao`, `exigirGestaoLocal`, `escopoDoCliente`, `conflitoDoGestor`, `AdminGestorGuard`) já está no código. Tasks 4 e 6 correm nesta mesma onda em outras worktrees e não estão aqui.

Premissas medidas em 23 dez 2026 contra `origin/dev` (`feff2b2`):
- `paciente.guard.ts:27`, `paciente.service.ts` (251, 305, 361, 478, 620, 711, 810), `paciente.foto.ts` (66, 138, 163), `paciente.prontuario.ts:388`, `profissionais/catalogo.ts:10`, `criar.ts:147`, `foto.ts` (50, 122, 146) e `profissionais.service.ts` (116, 152, 164, 311) ainda chamam `exigirGestao`.
- `ProfissionaisController` não grava `pedido.atorGestao`; busca textual em `profissionais.service.ts` ainda não agrupa o `or` entre parênteses e não retorna `clienteId`/`clienteNome`.
- `UsuariosController.inativar` não repassa `authorization` para `inativarUsuario`; `usuarios.service.ts` ainda usa `Math.random` para senha temporária e `listarUsuarios` não filtra cliente nem retorna `clienteId`/`clienteNome`.
- `paciente.service.ts` ainda não mapeia `23505` para 409, confere unicidade antes da unidade, engole falha de `apagarUsuario` e não implementa a trava `for update` em `usuario` nem a proteção de reativação de `PATCH /pacientes/:id/situacao`.
- Fakes em `pacientes.test.ts:96-98`, `profissionais-foto.test.ts:65-67` e `profissionais.test.ts` (140-143, 255-257, 491-493, 849-851) lançam erro em `lerUsuario`; `profissionais.test.ts:158-223` espera 403/bootstrap em `/cbos`.

## Scope

Migração completa de `pacientes/`, `profissionais/` e `usuarios/` conforme `### Autorização e sessão`, `### Cadastros existentes` e `## Plano de testes`:
- `pacientes/`:
  - `PacienteGuard` chama `exigirGestaoLocal` (`Sem permissão para gerenciar pacientes.`) e grava `pedido.atorGestao`; controller repassa o ator ao serviço e `chamar` aplica `conflitoDoGestor` + log sem PII;
  - `escopoDoCliente` em todas as listas, leituras, `UPDATE`/`DELETE` (`rowCount = 1`), foto (conferir cliente **antes** de subir ao MinIO em `POST /pacientes/:id/foto`), `prontuario` e `semearProntuarioGestao` (reaproveitando `AtorGestao` em `obterPaciente` sem autenticar de novo), `convenio` e `senha-temporaria` (criando `usuario` com `paciente.cliente_id` e gravando `autor_id = ator.usuarioId`);
  - em `POST /pacientes` e `PATCH /pacientes/:id`, conferir cliente e `unidadeId` (mesmo cliente) **antes** da unicidade e antes de `criarUsuario` (admin unidade ausente → 400; gestor unidade ausente → 404; outro cliente → 404);
  - mapear `23505` (`paciente_cpf_key`, `paciente_email_key`, `paciente_cns_key`, `usuario_email_key`) para 409 antes do 503;
  - `PATCH /pacientes/:id/situacao`: idempotência de `inativo` (200 sem regravar `inativado_por`/`inativado_em`/`motivo_inativacao`), trava `for update` no `usuario` ligado, 403 `Só o administrador reativa este paciente.` para gestor quando `paciente.inativado_por` for admin ou ausente, preservar `usuario` bloqueado quando gestor reativa ficha cujo `usuario.inativado_por` não é nulo, auditoria `ficha = 'usuario'` sempre que `usuario.situacao` mudar;
  - logs `Conta externa órfã:` (com id, sem PII) quando `apagarUsuario` falhar e `Conta externa sem usuário local.` quando `criarUsuario` retornar 409 sem `usuario` local.
- `profissionais/`:
  - `ProfissionaisController` chama `exigirGestaoLocal` (default `Sem permissão para cadastrar profissional.`), grava `pedido.atorGestao`, repassa ao serviço e aplica `conflitoDoGestor` + log sem PII em `chamar`;
  - `escopoDoCliente` em todas as rotas — agrupando a busca `or` entre parênteses em `profissionais.service.ts` e exigindo `escopoDoCliente` + `rowCount = 1` (404 em 0 linhas) nos `UPDATE` de `atualizarProfissional` e `profissionais/foto.ts` (upload e remoção) —, foto conferindo cliente antes do MinIO, `obterProfissional` reaproveitando `AtorGestao`;
  - `listarProfissionais`, `obterProfissional`, `criarProfissional` (`fichaDeCorpo` / `FICHA` com `join cliente`) e `atualizarProfissional` retornam `clienteId` e `clienteNome`;
  - `catalogo.ts` troca `exigirGestao` por `exigirGestaoLocal` (CBO continua global);
  - `criar.ts` passa `ator` direto a `resolverClienteDoCadastro` (antes de `criarUsuario`) e grava `Conta externa órfã:` com id / `Conta externa sem usuário local.` sem PII.
- `usuarios/`:
  - `UsuariosController` repassa `pedido.atorGestao` e `authorization` (incluindo `inativar`) e aplica `conflitoDoGestor` + log sem PII em `chamar`;
  - `usuarios.service.ts` usa ator recebido (ou resolve com `exigirGestaoLocal` em chamada direta), gera senha temporária com `randomInt` (`node:crypto`, removendo `Math.random`), resolve cliente antes de `criarUsuario` (passando `ator` direto a `resolverClienteDoCadastro`), grava log `Conta externa sem usuário local.` sem PII no 409 de `criarUsuario` sem linha local, devolve `clienteId` e `clienteNome` em `listarUsuarios` e `criarUsuario` (gestor vê só próprio cliente e não vê admin) e aplica `escopoDoCliente` + `rowCount = 1` no `UPDATE` de `inativarUsuario`.
- Zero chamadas restantes de `exigirGestao(` em `pacientes/`, `profissionais/` e `usuarios/`.
- Atualizar fakes (`lerUsuario` + linha `admin` local) em `pacientes.test.ts`, `profissionais.test.ts` (incluindo `:158-223` passando a esperar 401 `Sessão inválida.` sem criar linha em `usuario`) e `profissionais-foto.test.ts`.
- Em `pacientes/`, `profissionais/` e `usuarios/`, passar `ator` (`AtorGestao`) diretamente a `resolverClienteDoCadastro` de `clientes.service.ts` (que já aceita `{ perfil: "admin" | "gestor"; clienteId: string | null }`), sem duplicar a lógica localmente.

Fora: `clientes/`, `unidades/`, `campanhas/`, `clientes-isolamento.test.ts` e `apps/gestao`.

## Verification

- Commands that must pass:
  - `node --test services/api/test/pacientes.test.ts services/api/test/profissionais.test.ts services/api/test/profissionais-foto.test.ts` (banco descartável; não altera `todasaude`)
  - `services/api/node_modules/typescript/bin/tsc -p services/api --noEmit`
- Acceptance criteria covered: critérios 1 e 2 da fase #98 para pacientes, profissionais, CBO e usuários (critérios 4, 5, 6 e 10 da spec do épico).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #98`.
