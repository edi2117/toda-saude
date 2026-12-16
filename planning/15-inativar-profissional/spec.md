# Inativar profissional — Spec

## References

- Card: [#15](https://github.com/edi2117/toda-saude/issues/15) — repo `edi2117/toda-saude`
- Cadastros: `documentos/ESPECIFICACAO-CADASTROS.md` seção 4.3 e aceite 9. O motivo, a reativação e o administrador não entram: o card os tirou.

## Execution

- Repo: `edi2117/toda-saude` (working dir `toda-saude-municipal-ia/`)
- Base branch: `main`. Não existe `dev`. Commit medido em 14 dez 2026: `origin/main` `cbdc573`.
- Feature branch: `feat/15-inativar-profissional`, saindo de `origin/main`. Não sai de `feat/39-crud-profissional`.
- Profundidade lite, escolhida em 14 dez 2026. A rota no board continua Completa. O documento é o esqueleto curto.

## Requisitos & critérios de aceite

1. Dado um token `gestao` e um profissional `convite_pendente` ou `ativo`, quando `POST /profissionais/:id/inativar` sem corpo, então a resposta é 200 com a mesma ficha do GET, `situacao: "bloqueado"`, sem `senhaTemporaria`. A linha de `profissional` continua. A conta de autenticação do profissional fica desativada (`ativo = false` em `autenticacao_conta`) (a definir no serviço de autenticação: hoje o serviço não tem endpoint para desativar conta, só o banco). "Entrar" aqui é o próximo login: quem já tem token continua passando em `verificarToken` até a sessão expirar. O token é opaco e a sessão vive no Redis por 8 h; esta spec não encerra sessões nem altera esse prazo. A próxima entrada, com a conta desativada, recebe 401 em `POST /v1/sessoes` e não emite token.
2. Dado o mesmo profissional já `bloqueado`, quando o POST se repete, então a resposta é 409 `{ "mensagem": "Este profissional já está bloqueado." }`. A situação não muda, não nasce outra auditoria e `desligarUsuario` não é chamado.
3. Dado token `medicina`, `enfermagem`, `odontologia`, `apoio`, `vigilancia` ou `gestao_unidade`, ou pedido sem token, quando chama o POST, então a resposta é 403 `Sem permissão para cadastrar profissional.` ou 401 `Sessão inválida.` A situação não muda e `desligarUsuario` não é chamado.
4. Dado um profissional que este POST não tocou e que segue `ativo`, quando a entrada é tentada, então a conta continua `ativo = true` e o login emite token.
5. Na edição em `/cadastros/profissionais/:id`, com situação `Ativo` ou `Convite pendente`, o botão `Inativar` abre no painel a frase `Inativar este profissional? Ele deixa de conseguir entrar. Esta tela não reativa.` Os botões são `Confirmar inativação` e `Cancelar`. Cancelar não chama a API. Confirmar chama o POST. Sucesso troca o rótulo para `Bloqueado` e esconde o botão e a frase. 409 ou 502 mostram `mensagem` e não escondem a ficha. Situação já `Bloqueado` não mostra o botão. A frase não autoriza nada: quem autoriza é o token `gestao`.

## Premissas medidas

- `git branch -a` em 14 dez 2026 não tem `dev`. `origin/main` é `cbdc573`. O checkout desta sessão é `feat/39-crud-profissional` (`51087a9`); a spec não usa os arquivos dessa branch.
- Nesta branch, `services/api/src/auth/` tem `portas.ts` (porta `PortasAutenticacao`), `autenticacao.ts` (adaptador `portasDaAutenticacao()`, que fala HTTP com o serviço `autenticacao` em `AUTENTICACAO_URL`, com a chave em `AUTENTICACAO_CHAVE`), `guard.ts` e `erro.ts`.
- `apps/atendimento/app/entrar/page.tsx` tem formulário de login próprio, que chama `POST {NEXT_PUBLIC_AUTENTICACAO_URL}/v1/sessoes` e guarda o token em `sessionStorage`. Esta spec não altera esse arquivo.
- `git show origin/main:services/api/src/profissionais/profissionais.controller.ts` linhas 31, 40, 45, 50 e 62: criar, listar, obter, editar e senha temporária. Não há inativar.
- `git show origin/main:services/api/src/auth/guard.ts` linha 30 recusa quem não é `gestao` com `Sem permissão para cadastrar profissional.` `abrirSessao` lê `situacao` e não recusa `bloqueado`.
- `git show origin/main:services/api/src/profissionais/profissionais.service.ts` linha 262: `gravarAuditoria` grava `acao` `editar`.
- `git show origin/main:apps/gestao/app/cadastros/profissionais/formulario.tsx` linhas 111–112: situação só leitura. `rotuloSituacao` já devolve `Bloqueado`, `Ativo` e `Convite pendente`.
- `git show origin/main:apps/gestao/app/cadastros/profissionais/[id]/page.tsx` linhas 157–160: `Nova senha temporária` só quando `convite_pendente`.
- `docker exec todasaude-postgres psql -U todasaude -d todasaude -c '\d usuario'` em 14 dez 2026: `usuario_situacao_check` aceita `convite_pendente`, `ativo` e `bloqueado`. Contagem: `ativo` 1, `convite_pendente` 2, `bloqueado` 0. `profissional` tem 2 linhas. `schema_migracao` tem `001_cadastro_acesso.sql`, `001_profissional.sql` e `002_profissional_ficha.sql`. Depois dessa medição, `services/api/db/005_conta_autenticacao.sql` renomeou a coluna do id de login para `usuario.conta_id` (id da conta no serviço de autenticação).

## Technical Overview

O papel `gestao` desliga o login do profissional, desativando a conta no serviço de autenticação, e marca `usuario.situacao` como `bloqueado`. A ficha fica. Token já emitido continua válido até a sessão expirar. Não há rota de reativar.

## Implementation Details

### API

`POST /profissionais/:id/inativar`, sem corpo. `ProfissionaisController` segue o `chamar` que transforma `ErroHttp` em `{ "mensagem" }`.

`inativarProfissional` em `profissionais.service.ts`:

1. `exigirGestao`. Sem token ou token inválido: 401 `Sessão inválida.` Outro papel: 403 `Sem permissão para cadastrar profissional.` A frase é a que `exigirGestao` já usa. Não nasce outra.
2. Lê `profissional.id`, `usuario.id` como `usuario_id`, `usuario.conta_id` e `usuario.situacao`. Sem a linha: 404 `Profissional não encontrado.`
3. Se `situacao` já é `bloqueado`: 409 `Este profissional já está bloqueado.` Não chama `desligarUsuario` nem grava auditoria. Vale para o segundo POST depois de um 200. Dois POST ao mesmo tempo podem os dois passar deste passo; os dois desligam o login e um só grava a auditoria.
4. `desligarUsuario(conta_id)`. Conta inexistente (404 em `GET /v1/contas/:id`), ou conta que já estava com `ativo = false`, segue em frente e não cria conta. Outra falha: a situação não muda e a resposta é 502 `Não foi possível bloquear o login.` Não há chamada que devolva `ativo = true`.
5. Transação no mesmo client: `update usuario set situacao = 'bloqueado' where id = $usuario_id and situacao <> 'bloqueado'`. Zero linhas: outro pedido gravou; não grava auditoria e responde 409 com a mesma mensagem. A conta fica desativada. Uma linha: no mesmo client, antes do commit, o insert de auditoria com as colunas de `gravarAuditoria` (`acao` `editar`, `campo` `situacao`, `valor_anterior` a situação lida no passo 2, `valor_novo` `bloqueado`, `ficha` `profissional`, `ficha_id` o id do profissional). Não chamar `gravarAuditoria(pool, ...)`, que grava fora da transação. Commit.
6. Se o commit falhar, a situação continua a anterior, a conta fica com `ativo = false` e a resposta é 502 `Não foi possível bloquear o login.` O POST seguinte chama `desligarUsuario` de novo, a leitura da conta vê `ativo = false`, o update grava `bloqueado` e responde 200. Não cria conta no serviço de autenticação. Esta rota só atualiza usuário de `tipo` `profissional`, o valor gravado em `criar.ts`. Não altera administrador, então não alcança o último `gestao` ativo.

A resposta 200 é o objeto do GET, com `situacao: "bloqueado"`. Lista e GET por id continuam devolvendo a linha.

`convite_pendente` e `ativo` seguem o mesmo caminho. Não se apaga `profissional` nem `usuario`. Não se chama `apagarUsuario`.

### Serviço de autenticação

`PortasAutenticacao` ganha `desligarUsuario(id: string): Promise<void>`. `portasDaAutenticacao()` em `autenticacao.ts` lê a conta com `GET /v1/contas/:id` (header `x-chave-interna`). 404 segue sem criar conta. `ativo` já `false` segue sem outra chamada. `ativo` `true` desativa a conta, sem mudar senha, e-mail, login nem papel (a definir no serviço de autenticação: hoje não há endpoint para isso; a spec não inventa um). Outra falha de leitura ou de desativação lança `ErroHttp` 502 `Não foi possível bloquear o login.` Não existe método de religar. Todo objeto tipado como `PortasAutenticacao` no teste implementa o método.

### Tela

Em `apps/gestao/app/cadastros/profissionais/[id]/page.tsx`, abaixo do formulário. Situação diferente de `bloqueado`: botão `Inativar`. O clique só mostra a frase e os dois botões do critério 5. `Confirmar inativação` chama `inativarProfissional` de `@todasaude/api-client`, POST sem corpo. `Cancelar` esconde a frase. O cliente novo exporta a função em `packages/api-client/src/profissionais.ts` e em `packages/api-client/src/index.ts`.

## File Change Summary

- `services/api/src/auth/portas.ts` — método `desligarUsuario` em `PortasAutenticacao`.
- `services/api/src/auth/autenticacao.ts` — leitura da conta e desativação (`ativo = false`) em `portasDaAutenticacao()` (a definir no serviço de autenticação).
- `services/api/src/profissionais/profissionais.service.ts` — `inativarProfissional`.
- `services/api/src/profissionais/profissionais.controller.ts` — `POST profissionais/:id/inativar`.
- `packages/api-client/src/profissionais.ts` e `packages/api-client/src/index.ts` — cliente do POST.
- `apps/gestao/app/cadastros/profissionais/[id]/page.tsx` — frase e botões.
- `services/api/test/profissionais.test.ts` — casos abaixo e o método no falso.

## Migrations & compatibilidade

N/A. `usuario.situacao` já aceita `bloqueado`. Nenhuma coluna nova. Token já emitido continua válido de propósito.

## Rollback

Não há botão de reativar. Reverter um profissional é reativar a conta de autenticação (`ativo = true`, hoje só pelo banco do serviço de autenticação) e `update usuario set situacao = '<anterior>'`. A auditoria `editar` / `situacao` fica. Sem migration para desfazer.

## Verificação pós-deploy

Para o id inativado: `select u.situacao from usuario u join profissional p on p.usuario_id = u.id where p.id = '<id>'` devolve `bloqueado`, e `autenticacao_conta.ativo` da conta (`usuario.conta_id`) é `false`; `GET /v1/contas/:id` mostra `ativo: false`. A linha de `profissional` continua. Na edição, `Inativar` abre a frase, `Cancelar` não muda a situação e `Confirmar inativação` deixa o rótulo `Bloqueado`. Não é regra de faturamento.

## Plano de testes

Arquivo `services/api/test/profissionais.test.ts`, runner `node:test`, falso de `PortasAutenticacao` já usado pela ficha. O falso guarda `ativo` por id. `entrarDoFalso` devolve token só se `ativo` não for `false`. Não há Playwright.

- `inativar bloqueia o próximo login e conserva a ficha` — critério 1. Profissional criado (`convite_pendente`): 200, GET seguinte `bloqueado`, `count(*)` de `profissional` igual, auditoria uma linha `editar` / `situacao` / `convite_pendente` / `bloqueado`. `entrarDoFalso` antes devolve token; depois, `null`. `verificarToken` do token antigo continua devolvendo a identidade.
- `ativo também é inativado` — critério 1 para `ativo`. `update` direto para `ativo`, POST 200, auditoria com `valor_anterior` `ativo`.
- `inativar de novo recusa` — critério 2. Segundo POST 409, uma auditoria, uma chamada a `desligarUsuario`.
- `outro papel não inativa` — critério 3. Cada papel do critério e o pedido sem token. Situação segue a de antes. `desligarUsuario` não é chamado.
- `quem não foi inativado continua entrando` — critério 4. Segundo profissional `ativo` sem POST: `ativo` segue `true` e `entrarDoFalso` devolve token.
- `serviço de autenticação fora não grava` — `desligarUsuario` lança. Situação igual, zero auditoria, 502 `Não foi possível bloquear o login.`
- `login já desligado ainda grava` — `ativo` já é `false`. POST 200, situação `bloqueado`, sem conta nova. Cobre o POST que segue um commit falho.
- `id ausente` — 404 `Profissional não encontrado.` e `desligarUsuario` não é chamado.
- `conta já ausente no serviço de autenticação` — leitura da conta 404. POST 200, situação `bloqueado`, conta não é recriada.

A frase da tela não tem teste de browser. O critério 5 fica coberto pela leitura de `page.tsx` na revisão: os três textos e o POST só no confirmar.

## Technical Decisions

- 14 dez 2026, profundidade lite. A mudança cabe numa ação e numa tela.
- 14 dez 2026, só a próxima entrada falha. Token já emitido (sessão opaca de 8 h no Redis) não é recusado pela API.
- 14 dez 2026, segundo POST em quem já está `bloqueado` responde 409 e não chama o serviço de autenticação.
- 14 dez 2026, a confirmação é frase no painel. A caixa do navegador foi descartada: a gestão não usa diálogo nativo.
- A auditoria usa as mesmas colunas e a `acao` `editar` de `gravarAuditoria`, no client da transação. Não nasce `acao` `inativar`. Não há chamada que devolva `ativo = true`.
- Reativar, motivo, administrador, inativar a si mesmo e o app de atendimento ficam fora, como no card.

## Coding Standards

TypeScript e o `ErroHttp` já usados em profissionais. Sem biblioteca nova, sem Playwright, sem SQL novo, sem campo no corpo. A situação continua só leitura no formulário. Nada além do que esta spec nomeia.

## Pareceres do painel

Painel Cursor em 14 dez 2026: produto, arquiteto e segurança. Mandatos em `claude-brain/plugins/gm/skills/_papeis/`. Subagentes só de leitura. Claude CLI não entrou.

| Papel | Veredito | O que mudou nesta spec |
| --- | --- | --- |
| Produto | Aprovar com ajustes | O critério 1 diz que "entrar" é o próximo login. A verificação pós-deploy inclui os três cliques. A rota não altera administrador. A mensagem 403 continua a de `exigirGestao`. |
| Arquiteto | Aprovar com ajustes | Saíram a chamada de religar e o `$usuario` solto. O update usa `usuario_id`. A auditoria entra no mesmo client da transação. A premissa do adaptador foi reescrita: o adaptador é o `autenticacao.ts`. |
| Segurança | Aprovar com ajustes | O prazo da sessão não foi inventado. Não há compensação que ligue o login de novo. |
