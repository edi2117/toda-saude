❌ Status: Not Started
Onda: 3
Depende de: 1, 2, 4, 5
Toca: `services/api/test/clientes-isolamento.test.ts`, `services/api/test/clientes.test.ts`
Camada: test

# Task 7: API — suíte de isolamento multi-cliente e varredura de rotas

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/98-login-gestor-e-isolamento`), already checked out by the `implementar` step. The base is `origin/dev` (`feff2b2` ou sucessor em `dev`).

This is task 7 of 8. Tasks 1, 2, 4 e 5 (autenticação, núcleo de auth, isolamento em todos os módulos da API) já estão no código. Task 8 corre nesta mesma onda em outra worktree e não está aqui.

Premissas medidas em 23 dez 2026 contra `origin/dev` (`feff2b2`):
- Não existe `services/api/test/clientes-isolamento.test.ts`.
- `services/api/test/banco-descartavel.ts` já existe (criado na Fase 1) para isolar testes em banco descartável sem alterar `todasaude`.
- `services/api/src/app.module.ts` registra todos os controllers (com `GestaoSenhaController` adicionado na Task 2).

## Scope

Criar `services/api/test/clientes-isolamento.test.ts` cobrindo **integralmente** todos os cenários descritos em `## Plano de testes` para este arquivo:
- Isolamento de listas (`pacientes`, `profissionais`, `unidades`, `campanhas`, `clientes`, `gestao/usuarios`), buscas textuais (`pacientes`, `profissionais` por nome/unidade/papel, `unidades`), `GET /cbos` global e `clienteNome` nas listas do admin.
- 404 em todas as rotas com `:id` do cliente B sem gravar linha nem objeto no MinIO (`POST`/`DELETE`/`GET` foto de paciente e profissional, `GET /unidades/:id/foto` autenticada com `private, no-store`/`nosniff`, imagem de campanha, prontuário, `POST /pacientes/:id/prontuario/demo`, `senha-temporaria`, `inativar`, `PATCH`/`PUT`).
- Regras de `unidadeId` no `POST`/`PATCH` de paciente (antes da unicidade: 400 admin ausente, 404 gestor ausente, 404 outro cliente), `clienteId` na criação (400 admin ausente, 403 gestor outro cliente — sem chamar `criarUsuario`; multipart em `POST /unidades` e `POST /campanhas`) e 400 `Cliente não muda neste cadastro.` em todos os `PATCH`/`PUT` (incluindo `PATCH /clientes/:id`, `PATCH /unidades/:id`, `PATCH /pacientes/:id/situacao`, `PUT /pacientes/:id/convenio`).
- `POST /gestao/usuarios` criando gestor com `senhaTemporaria`; `inativar` com cabeçalho HTTP do gestor; `senha-temporaria` com auditoria `autor_id` do gestor e criação de `usuario` no `cliente_id` do paciente.
- `conflitoDoGestor` (`409 Cadastro já existe.`) + log sem PII via HTTP vs mensagem original em chamada direta do serviço; lista fechada que não muda mensagem; `23505` concorrente em dois `POST /pacientes` (201 + 409, nunca 503).
- `PATCH /pacientes/:id/situacao`: idempotência de `inativo`, 403 `Só o administrador reativa este paciente.`, concorrência com segunda conexão segurando `for update` em `usuario`, auditoria `ficha = 'usuario'`.
- `PUT /gestao/senha` (com/sem `UPDATE_PASSWORD`, `senha_repetida` 400, auditoria `trocar-senha` tolerante a falha com log de `conta_id`), `PUT /v1/sessao/senha` e `POST /v1/senha/redefinir` da API com `senha_repetida` 400 (note que `sessao.controller.ts` abre `Client` a partir de `process.env.DATABASE_URL` e chama `AUTENTICACAO_URL`: sobrescrever/restaurar `DATABASE_URL` com `banco.url` e usar servidor HTTP stub local para `AUTENTICACAO_URL` para não tocar o banco `todasaude` vivo), `POST /v1/auth/validar` (casamento via `lerUsuario` e paciente/profissional 200), `POST /v1/senha/pergunta` com e-mail de gestor (404), `GET /clientes` sem linha local (401 sem criar usuário), gestor `convite_pendente` (403 em `/gestao/usuarios`).
- Em `services/api/test/clientes.test.ts`: conferir que a senha devolvida por `POST /gestao/usuarios` tem 16 caracteres do alfabeto já usado (agora gerada via `randomInt` pela Task 5).
- Logs `Conta externa órfã:` (com id, sem e-mail) e `Conta externa sem usuário local.` (sem e-mail).
- **Teste de varredura** lendo os controllers registrados em `app.module.ts`, falhando em qualquer rota com parâmetro, lista `GET` ou `POST`/`PATCH`/`PUT`/`DELETE` fora da lista percorrida e da lista fechada de exceções da spec.

Fora: alterar código de produção da API (se um teste revelar defeito real em produção, reportar/corrigir fora do escopo ou acionar o protocolo de desvio) e testes de `apps/gestao`.

## Verification

- Commands that must pass:
  - `node --test services/api/test/clientes-isolamento.test.ts services/api/test/clientes-guard.test.ts services/api/test/clientes.test.ts services/api/test/unidades.test.ts services/api/test/campanhas.test.ts services/api/test/pacientes.test.ts services/api/test/profissionais.test.ts services/api/test/profissionais-foto.test.ts` (regressão completa da API pós-merge da Onda 2, em bancos descartáveis; não altera `todasaude`)
  - Conferir que `exigirGestao(` em `services/api/src/` só aparece na definição em `services/api/src/auth/guard.ts`.
- Acceptance criteria covered: critérios 1 e 2 da fase #98 (critérios 2, 3, 4, 5, 6, 9 e 10 da spec do épico).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #98`.
