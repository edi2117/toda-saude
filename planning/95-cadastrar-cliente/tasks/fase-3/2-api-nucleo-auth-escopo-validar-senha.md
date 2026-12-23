❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `services/api/src/auth/portas.ts`, `services/api/src/auth/autenticacao.ts`, `services/api/src/auth/guard.ts`, `services/api/src/auth/guard-admin-gestor.ts`, `services/api/src/auth/validar.controller.ts`, `services/api/src/auth/gestao-senha.controller.ts`, `services/api/src/sessao/sessao.controller.ts`, `services/api/src/senha/recuperacao.controller.ts`, `services/api/src/app.module.ts`, `services/api/test/clientes-guard.test.ts`
Camada: back

# Task 2: API — núcleo de auth, escopo, validar e PUT /gestao/senha

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/98-login-gestor-e-isolamento`), already checked out by the `implementar` step. The base is `origin/dev` (`feff2b2` ou sucessor em `dev`).

This is task 2 of 8. No earlier task is required. Tasks 1 e 3 correm na mesma onda em outras worktrees e não estão aqui.

Premissas medidas em 23 dez 2026 contra `origin/dev` (`feff2b2`):
- `services/api/src/auth/portas.ts` define `UsuarioAdmin` sem `senhaTemporaria`; `autenticacao.ts` já lê `ContaRemota.senhaTemporaria` só em `lerAcoesRequeridas`.
- `services/api/src/auth/guard.ts` tem `exigirGestao`, `abrirSessao`, `garantirAdministrador`, `recusarClienteIdNaAlteracao`; não tem `AtorGestao`, `exigirGestaoLocal`, `escopoDoCliente` nem `conflitoDoGestor`.
- `services/api/src/auth/guard-admin-gestor.ts` usa `resolverIdentidade` sem checar papel externo, não bloqueia `convite_pendente` e `AdminGestorGuard` descarta o retorno.
- `services/api/src/auth/validar.controller.ts` não casa papel externo via `lerUsuario` nem devolve `clienteId`/`clienteNome`.
- Não existe `services/api/src/auth/gestao-senha.controller.ts` nem `services/api/test/clientes-guard.test.ts`.
- `services/api/src/app.module.ts` registra 13 controllers, sem `GestaoSenhaController`.

## Scope

Núcleo de autorização e troca de primeira senha em `services/api`, conforme `### Autorização e sessão`, `### Cadastros existentes` (helpers) e `## Plano de testes`:
- `portas.ts` e `autenticacao.ts`:
  - `UsuarioAdmin.senhaTemporaria?: boolean` preenchido por `lerUsuario` (`conta.senhaTemporaria === true`);
  - adicionar método **opcional** `definirSenhaDefinitiva?(id: string, senha: string): Promise<void>` em `PortasAutenticacao` (opcional para não quebrar fakes das Tasks 4 e 5) e implementá-lo em `portasDaAutenticacao` (`PUT /v1/contas/:id/senha` com `{ senha, temporaria: false }`, mapeando 400 `codigo === "senha_repetida"` para `ErroHttp(400, "A senha nova precisa ser diferente da temporária.")` e qualquer outro `!ok` para `ErroHttp(502, "Não foi possível atualizar a senha.")`).
- `guard.ts`:
  - exportar `AtorGestao`, `exigirGestaoLocal` (ordem exata de checagens da spec, `lerUsuario` uma única vez, `mensagemSemPermissao` default, sem bootstrap), `escopoDoCliente(ator, alias, valores)` e `conflitoDoGestor(ator, mensagem)`;
  - atualizar `exigirGestao` (mantida exportada sem quebrar assinaturas existentes) para conferir papel `gestao` via `lerUsuario`, exigir perfil local `admin` após `garantirAdministrador` e recusar `UPDATE_PASSWORD` com 403 `Troque a senha para entrar.`;
  - atualizar `abrirSessao` e `garantirAdministrador`: decidir bootstrap por `lerUsuario` quando papel resolvido for `gestao`/`gestao_unidade`, transação com auditoria `admin-bootstrap` (`quando = now()`), `rollback` + `release` antes de releitura pelo `pool` em conflito único, log `admin criado` com `conta_id` sem PII.
- `guard-admin-gestor.ts`: `exigirAdminOuGestor` delega para `exigirGestaoLocal(..., "Sem permissão.")` e retorna `AtorGestao`; `AdminGestorGuard` grava `pedido.atorGestao`.
- `validar.controller.ts`: consultar `usuario` (`left join cliente`) **antes** do ramo por perfil; para `admin`/`gestor`, pular `resolverIdentidade`, chamar `lerUsuario` uma única vez (casamento de papel; 403 `Sem permissão.` se incompatível) e devolver `clienteId` e `clienteNome` (nulos para admin e fora da gestão); manter `paciente`/`profissional` em `resolverIdentidade`; envolver `lerUsuario`, `resolverIdentidade` e `lerAcoesRequeridas` em `try/catch` para que `ErroHttp` ou falha de rede devolvam 502 `{ erro, mensagem: "Não foi possível confirmar o login." }` em vez de 500 sob `@Res()`.
- `gestao-senha.controller.ts` (registrado em `app.module.ts`): `PUT /gestao/senha` conforme spec (Bearer, `verificarToken` + `lerUsuario`, admin/gestor `ativo`, exige `senhaTemporaria === true`, 8–128 chars, chama `this.portas.definirSenhaDefinitiva` propagando 400 `senha_repetida` e 502 em outros erros, grava auditoria `trocar-senha` tolerante a falha com log de `conta_id`).
- `sessao.controller.ts` (`PUT /v1/sessao/senha`) e `recuperacao.controller.ts` (`POST /v1/senha/redefinir`): mapear 400 `codigo: "senha_repetida"` da autenticação para 400 com a frase da spec (sem apagar desafio em `recuperacao.controller.ts`), mantendo 503 para demais `!ok`.
- Novo `services/api/test/clientes-guard.test.ts` cobrindo todos os cenários do `## Plano de testes` para o guard e bootstrap.

Fora: migração dos módulos de domínio (`clientes/`, `unidades/`, `campanhas/`, `pacientes/`, `profissionais/`, `usuarios/`), `services/autenticacao` e `apps/gestao`.

## Verification

- Commands that must pass:
  - `node --test services/api/test/clientes-guard.test.ts` (banco descartável; não altera `todasaude`)
  - `services/api/node_modules/typescript/bin/tsc -p services/api --noEmit`
- Acceptance criteria covered: base de autorização/sessão dos critérios 1 e 2 da fase #98 (critérios 9 e 10 da spec do épico).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #98`.
