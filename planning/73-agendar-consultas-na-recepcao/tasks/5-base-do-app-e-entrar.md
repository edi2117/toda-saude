❌ Status: Not Started
Onda: 2
Depende de: 2
Toca: `apps/atendimento/package.json`, `apps/atendimento/next.config.ts`, `apps/atendimento/tsconfig.json`, `pnpm-lock.yaml`, `apps/atendimento/app/layout.tsx`, `apps/atendimento/app/page.tsx`, `apps/atendimento/app/entrar/page.tsx`, `apps/atendimento/app/globals.css`, `apps/atendimento/app/sessao.ts`
Camada: front

# Task 5: Base do app de atendimento e primeiro acesso em `/entrar`

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/73-agendar-consultas-na-recepcao/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 5 of 8. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui.

Premissas da spec em que esta task se apoia: sem senha temporária, o `GET /eu` ativa a conta; a branch roda em tela sem tocar o stack dev; FullCalendar 6 serve em React 19 e a `latest` é a 7 (por isso a versão exata); CORS aceita `PUT`.

## Scope

Seção *App de atendimento — base* da spec, inteira: dependências, `transpilePackages`, `layout.tsx`, `globals.css`, `sessao.ts`, `/entrar` com a definição da primeira senha, e o link em `page.tsx`.

- `globals.css` traz os estilos que as telas das tasks 6, 7 e 8 vão compartilhar: colunas e empilhamento abaixo de 980 px, cartão, faixa, lista de botões, formulário em linha (dias, intervalos e bloqueios), `dialog`, mensagem de erro e de situação, e os três estados de horário (`livre`, `ocupado`, `bloqueado`). A task 8 não edita este arquivo.
- `tsconfig.json`: acrescente `"test"` ao `exclude`, igual a `apps/gestao/tsconfig.json`. Não está no *File Change Summary*; foi medido no planejamento que, sem isso, o teste da spec (`apps/atendimento/test/agenda.test.ts`, que importa com `.ts`) derruba o typecheck deste app.
- `PUT /v1/senha` sem resposta, com 5xx, 401 ou 409 não diz se a senha mudou (a gravação vem antes de encerrar as sessões). A spec não descreve este caso; trate com o passo seguinte dela: tente entrar com a senha nova. Entrou, segue o fluxo; não entrou, mostra a falha e mantém o formulário.
- `/agenda` ainda não existe nesta onda: depois de entrar, o destino responde 404 até a task 6. O que se prova aqui é a navegação para `/agenda` e a conta `ativo`.

Fora desta task: qualquer arquivo em `app/agenda/`, o cliente em `packages/api-client` e o serviço de autenticação.

## Verification

Preparo, a partir da raiz da worktree. `pnpm` não está no PATH desta máquina: onde a spec escreve `pnpm`, use `npx -y pnpm@9.15.9`.

```bash
npx -y pnpm@9.15.9 install --frozen-lockfile
(cd services/autenticacao && npx prisma generate)   # sem isto o typecheck da autenticação falha
```

Ao acrescentar as dependências, rode `npx -y pnpm@9.15.9 install` uma vez sem `--frozen-lockfile` e confira que o diff do `pnpm-lock.yaml` só traz o importador de `apps/atendimento` e os pacotes do FullCalendar (e o que eles puxam).

```bash
npx -y pnpm@9.15.9 install --frozen-lockfile
npx -y pnpm@9.15.9 --filter @todasaude/atendimento exec tsc --noEmit
(cd apps/atendimento && npx next build)
```

Verificação em tela: suba os três processos do "Roteiro em tela" da spec, na ordem de lá, trocando o que é compartilhado para não bater em outra task nem no stack dev: banco `todasaude_card73_t5`, `REDIS_URL` na base `5`, autenticação na porta `4125`, API na `4115`, tela na `3115`. Chrome com perfil temporário e `--disable-web-security`. Comece com `dropdb --if-exists` do banco desta task e `createdb`: o `db push` exige banco vazio, e só pode rodar contra ele. Se uma porta da task já estiver ocupada, descubra de quem é antes de qualquer coisa; só encerre processo desta task. Prints ficam fora da árvore do repositório e o caminho vai no resumo. No fim, encerre só os processos que esta task abriu (por PID), apague o banco e as chaves `sess*` da base `5`.

Passos: 1 e 2 do roteiro; senhas diferentes; senha igual à temporária; login de `gestao` recusado nesta estação com o token esquecido; e a senha já trocada com `GET /eu` falhando (intercepte a chamada no Chrome), que volta ao login com a mensagem da spec; e a resposta do `PUT` perdida depois de gravar, que mesmo assim chega a `/agenda`. Confira por SQL que `usuario.situacao` virou `ativo`, e que a senha não ficou em `sessionStorage` nem em `localStorage`.

Acceptance criteria covered: 10 (tela).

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
