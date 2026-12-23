❌ Status: Not Started
Onda: 2
Depende de: 2
Toca: `apps/gestao/app/cadastros/profissionais/sessao.ts`, `apps/gestao/app/cadastros/profissionais/credencial.ts`, `apps/gestao/app/(publico)/textos.ts`, `apps/gestao/app/(publico)/entrar/formulario.tsx`, `apps/gestao/app/(publico)/entrar/esqueci/formulario.tsx`, `apps/gestao/app/(publico)/entrar/esqueci/page.tsx`, `apps/gestao/app/(publico)/entrar/primeira-senha/`, `apps/gestao/test/site-publico.test.ts`
Camada: front

# Task 6: Gestão — sessão, login com gestao_unidade, primeira senha e /entrar/esqueci

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/95-cadastrar-cliente/spec.md`](../../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named in the phase card `gm:spec-ref` (`feat/98-login-gestor-e-isolamento`), already checked out by the `implementar` step. The base is `origin/dev` (`feff2b2` ou sucessor em `dev`).

This is task 6 of 8. Task 2 (`POST /v1/auth/validar` com `clienteId`/`clienteNome` e `PUT /gestao/senha`) já está no código. Tasks 4 e 5 correm nesta mesma onda em outras worktrees e não estão aqui.

Premissas medidas em 23 dez 2026 contra `origin/dev` (`feff2b2`):
- `sessao.ts` guarda `nome`, `email`, `papel`, `tipo`, `situacao`, sem `perfil`, `clienteId` nem `clienteNome`.
- `credencial.ts` recusa papel diferente de `gestao`, fixa `papel: "gestao"`, chama apenas `GET /eu` e não chama `POST /v1/auth/validar`.
- `apps/gestao/app/(publico)/textos.ts` guarda `entrar.esqueci = "Esqueci a senha"`; `entrar/formulario.tsx` mostra link para `/entrar/esqueci` e navega direto para `/administracao`.
- Não existe `apps/gestao/app/(publico)/entrar/primeira-senha/`.
- `apps/gestao/test/site-publico.test.ts` exige a frase antiga e proíbe `type="password"` / `<form` fora de `entrar/formulario.tsx` e `entrar/esqueci/formulario.tsx`.

## Scope

Fluxo público de entrada e primeira senha da gestão conforme `### Autorização e sessão`, `### Telas` e `## Plano de testes`:
- `sessao.ts`: estender `UsuarioSessao` com `perfil?: "admin" | "gestor" | "profissional" | "paciente" | ""`, `clienteId?: string | null` e `clienteNome?: string | null` (preservando leitura segura de `sessionStorage` para sessões anteriores sem esses campos).
- `credencial.ts`: aceitar `gestao` ou `gestao_unidade` sem fixar `gestao`; após receber o token, chamar `GET /eu` primeiro e em seguida `POST /v1/auth/validar`; gravar `perfil`, `clienteId` e `clienteNome`; limpar token se `/eu` ou `validar` falhar; retornar estado explícito de `autenticar` (`"ok" | "primeira-senha" | "erro"`, ou equivalente tipado usado em `entrar/formulario.tsx`) para sinalizar `UPDATE_PASSWORD`; `garantirUsuarioDaSessao` recarrega `/eu` + `validar` quando faltar `perfil`; função auxiliar para `PUT /gestao/senha` (tratando 400 `senha_repetida` / tamanho e 502 com a frase da spec).
- `(publico)/textos.ts`: `entrar.esqueci` = `"Esqueceu a senha? Peça a redefinição a quem opera o sistema."`.
- `(publico)/entrar/formulario.tsx`: remover link para `/entrar/esqueci` e `urlEsqueciSenha`, exibir o texto `entrar.esqueci`; no sucesso com `UPDATE_PASSWORD` ir para `/entrar/primeira-senha`, senão para `/administracao`.
- `(publico)/entrar/primeira-senha/`: nova tela (`page.tsx` + `formulario.tsx`) pedindo senha nova e confirmação (`As senhas não conferem.`), voltando a `/entrar` sem token, chamando `PUT /gestao/senha`, apagando token no sucesso e exibindo `Senha atualizada. Entre de novo com ela.` com link para `/entrar`.
- `(publico)/entrar/esqueci/`: manter chamada a `redefinirSenha`, remover o kicker `Acesso da Gestão` e informar que a troca vale para login de profissional ou paciente e que admin/gestor pedem redefinição a quem opera o sistema; exibir `Não foi possível atualizar a senha.` em caso de falha/401.
- `apps/gestao/test/site-publico.test.ts`: atualizar conforme `## Plano de testes` (frase nova, `/entrar` sem `/entrar/esqueci` nem `urlEsqueciSenha`, `/entrar/esqueci` sem kicker `Acesso da Gestão`; para `entrar/primeira-senha/formulario.tsx`, não usar `continue` irrestrito — liberar `type="password"`, `<form`, `fetch(` e `sessionStorage`, mas **continuar** proibindo `method=`, `sendBeacon`, `location.href` e `"use server"`).

Fora: menu lateral (`shell-administracao.tsx`), telas de cadastro/listas em `apps/gestao/app/cadastros/`, `apps/gestao/test/clientes.test.ts` e rotas da API.

## Verification

- Commands that must pass:
  - `node --test apps/gestao/test/site-publico.test.ts apps/gestao/test/clientes.test.ts`
  - `apps/gestao/node_modules/typescript/bin/tsc -p apps/gestao --noEmit --pretty false --incremental false`
- Acceptance criteria covered: parte de login, primeira senha e `/entrar/esqueci` do critério 1 e do critério 3 da fase #98 (critérios 8, 9 e 10 da spec do épico).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #98`.
