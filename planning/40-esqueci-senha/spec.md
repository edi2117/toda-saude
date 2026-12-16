# Esqueci a senha no atendimento, com conferência da gestão — Spec

## References
- Card: [#40](https://github.com/edi2117/toda-saude/issues/40) — repo `edi2117/toda-saude`
- Decisão de entrega da senha: comentário do card de 13 dez 2026 (https://github.com/edi2117/toda-saude/issues/40#issuecomment-7678626187)
- PRD: não há

## Execution
- Repo: `edi2117/toda-saude` (working dir `toda-saude-municipal-ia/` no workspace; esta spec foi escrita na worktree `toda-saude-municipal-ia-40-esqueci-senha/`)
- Base branch: `main`. Não existe `dev` (`git branch -a` em 13 dez 2026). Commit medido: `origin/main` `cbdc573`.
- Feature branch: `feat/40-esqueci-senha`, saindo de `origin/main`
- Motivo da base: N/A — a PR nasce na `main`

## Requisitos & critérios de aceite

**C1 — Pedir no atendimento não troca nada, não revela nada e diz o que fazer.**
Dado qualquer e-mail, quando alguém envia o formulário de `/esqueci-senha` (link na home do atendimento), a API responde 202 com o mesmo corpo e leva pelo menos 500 ms, exista a conta ou não. A mensagem manda procurar a coordenação da unidade com documento com foto. Para um profissional com `usuario.situacao = 'ativo'`, abre um pedido em `pedido_senha`, ou soma ao pedido em curso sem mudar a situação dele. A senha da conta de autenticação não muda. A partir do sexto pedido da mesma origem em 15 minutos, a resposta é 429.

**C2 — A gestão é avisada, confere e só a aprovação gera a senha.**
Dado um pedido aberto, a lista de profissionais da gestão mostra `Pedidos de senha (N)` com N pedidos abertos. Quando um usuário com papel `gestao` aprova informando como conferiu a identidade, a API grava uma senha aleatória de 16 caracteres com `temporaria: true` na conta do profissional (`PUT /v1/contas/:id/senha`, que também encerra todas as sessões da conta) e devolve essa senha uma vez. O pedido passa a `aprovado`. Em pedido aprovado e ainda não concluído, o administrador pode gerar outra senha. Marcar como suspeito fecha o pedido e nada muda na conta de autenticação. Pedido suspeito ou concluído responde 409. Papel diferente de `gestao` responde 403. A senha não é gravada no Postgres nem aparece em log ou na auditoria.

**C3 — O profissional troca a senha e o pedido fecha.**
Dado um pedido aprovado, quando o profissional entra com a senha aleatória, a conta segue com senha temporária pendente (`senhaTemporaria` true) até ele definir a senha nova; a troca pelo próprio profissional é (a definir no serviço de autenticação). No primeiro `GET /eu` depois disso, sem senha temporária pendente em `lerAcoesRequeridas`, o pedido passa a `concluido` e a gestão vê a data e a hora da conclusão.

## Premissas medidas

Ambiente de dev fora do ar nesta sessão: Postgres (5432) e API (4010) recusaram conexão em 13 dez 2026, e a máquina não tem Docker. As premissas abaixo foram medidas contra o repositório em `origin/main` `cbdc573`. As que dependem do ambiente estão em **Pontos abertos** (medir no início da implementação, com o ambiente de pé; se algum falhar, a implementação para e a spec ganha emenda):

1. `PUT /v1/contas/:id/senha` com `temporaria: true` num usuário `ativo` marca a conta com senha temporária. Prova: aprovar um pedido de um profissional ativo de teste e consultar `GET /v1/contas/:id` (header `x-chave-interna`); devolve `senhaTemporaria: true`.
2. Depois da troca da senha pelo profissional, `GET /v1/contas/:id` devolve `senhaTemporaria: false`. Prova: a mesma conta, consultada pelo serviço. Como o profissional troca a própria senha é (a definir no serviço de autenticação): hoje não há endpoint público para isso. Sem ele, o C3 não fecha ponta a ponta; a implementação para e a spec ganha emenda.
3. `PUT /v1/contas/:id/senha` encerra todas as sessões da conta. Prova: entrar com a conta em `POST /v1/sessoes`, guardar o token, aprovar o pedido e chamar `GET /v1/sessoes/atual` com o token antigo; responde 401. O token é opaco e a sessão vive no Redis por 8 h, então não há prazo de token a medir: a sessão antiga cai na troca da senha.
4. O banco `todasaude` da dev tem `usuario`, `auditoria` e `schema_migracao` com as colunas da tabela acima. Prova: `\d usuario`, `\d auditoria` e `select nome from schema_migracao`. Na `main`, nada cria essas tabelas; a 001 já depende delas, e a 002 depende do mesmo jeito.
5. O `req.ip` que a API enxerga. Prova: logar `req.ip` uma vez num pedido feito pelo navegador da máquina e conferir se é o IP do cliente ou o gateway do Docker (a porta 4010 é publicada em `services/api/docker-compose.yml`). Se for o gateway, `API_TRUST_PROXY` continua `0` na dev e o limite vale para a máquina inteira, o que é aceito na dev; produção declara o valor no deploy.

Os antigos pontos 3 e 6 (derrubar sessões e janela do token antigo) viraram o ponto 3: a troca de senha já encerra as sessões e o token é opaco, então a lista tem cinco pontos.

## Technical Overview

O pedido não toca o serviço de autenticação. Ele só grava uma linha em `pedido_senha`. A gestão vê quantos pedidos estão abertos, lista, aprova informando como conferiu a identidade, ou marca como suspeito. A aprovação reaproveita a porta `definirSenhaTemporaria` (`PUT /v1/contas/:id/senha`, que já encerra as sessões da conta) e o gerador `senhaTemporaria()`. Não há porta nova. A conclusão é detectada no `GET /eu`, como já acontece com o convite. Duas telas novas: `/esqueci-senha` no atendimento e `/cadastros/profissionais/pedidos-senha` na gestão. Nenhuma infraestrutura nova, nenhum e-mail (o serviço de autenticação não tem SMTP), serviço de autenticação sem mudança.

## Implementation Details

### Migração `002_pedido_senha.sql`

Arquivo novo `services/api/db/002_pedido_senha.sql`:

```sql
create table pedido_senha (
  id uuid primary key,
  usuario_id uuid not null references usuario (id),
  situacao text not null check (situacao in ('aberto', 'aprovado', 'suspeito', 'concluido')),
  aberto_em timestamptz not null default now(),
  ultimo_pedido_em timestamptz not null default now(),
  vezes integer not null default 1 check (vezes >= 1),
  primeira_origem text,
  ultima_origem text,
  conferencia text,
  decidido_por uuid references usuario (id),
  decidido_em timestamptz,
  concluido_em timestamptz
);

create unique index pedido_senha_um_em_curso
  on pedido_senha (usuario_id)
  where situacao in ('aberto', 'aprovado');

create table tentativa_senha (
  id uuid primary key,
  origem text not null,
  quando timestamptz not null default now()
);

create index tentativa_senha_origem_quando on tentativa_senha (origem, quando);
```

`origem` é o IP normalizado: IPv4 inteiro; IPv6 reduzido ao prefixo /64 (as quatro primeiras partes, expandidas); IPv4 mapeado em IPv6 (`::ffff:a.b.c.d`) vira o IPv4. `tentativa_senha` não guarda e-mail. `conferencia` guarda o texto que o administrador digitou ao aprovar; nunca a senha.

`services/api/src/db/migrate.ts`: `VERSAO` vira a lista `["001_profissional.sql", "002_pedido_senha.sql"]`. `caminhoDoSql(nome, cwd)` recebe o nome e procura `services/api/db/<nome>` e `db/<nome>`. `migrar` aplica cada versão ausente em `schema_migracao`, na ordem, cada uma na própria transação. A 001 mantém o seed do CBO e a checagem das 83 linhas. A 002 só executa o SQL. Falha numa versão desfaz só ela e interrompe o bootstrap.

### Timeout nas chamadas ao serviço de autenticação

Não há porta nova em `services/api/src/auth/portas.ts`: `PortasAutenticacao` já tem `definirSenhaTemporaria` e `lerAcoesRequeridas`.

`services/api/src/auth/autenticacao.ts`: as chamadas `pedir` e `enviar` passam `signal: AbortSignal.timeout(10_000)` ao `fetch`. Timeout ou erro de rede vira o mesmo `ErroHttp` 502 que essas funções já lançam.

### Serviço `services/api/src/senha/pedidos.service.ts` (novo)

Mensagens fixas, em constantes exportadas:
- `MENSAGEM_PEDIDO = "Se o e-mail for de um profissional ativo, o pedido foi registrado. Procure a coordenação da sua unidade, com documento com foto, para receber a senha nova."`
- `MENSAGEM_LIMITE = "Muitas tentativas. Tente de novo em alguns minutos."`
- `MENSAGEM_SEM_EMAIL = "Informe o e-mail."`
- `MENSAGEM_SEM_CONFERENCIA = "Informe como a identidade foi conferida."`

**`pedirNovaSenha({ corpo, ip }, deps, opcoes = { minimoMs: 500 })`**
1. `email` = `corpo.email` se for string, aparado e em minúsculas. Vazio ou maior que 254 caracteres → 400 `MENSAGEM_SEM_EMAIL`, sem esperar o mínimo e sem contar tentativa.
2. Marca o início. Daqui em diante, toda resposta, inclusive 429 e erro 500, só sai depois de completar `minimoMs` desde o início (`try/finally` com espera).
3. Numa transação: `select pg_advisory_xact_lock(hashtext($origem))`; apaga `tentativa_senha` com `quando < now() - interval '1 day'`; conta as tentativas da `origem` em `now() - interval '15 minutes'`; se forem 5 ou mais, faz commit e responde 429 `MENSAGEM_LIMITE`; senão insere a tentativa (`randomUUID()`).
4. Na mesma transação: `update pedido_senha set primeira_origem = null, ultima_origem = null where coalesce(concluido_em, decidido_em) < now() - interval '90 days' and situacao in ('suspeito', 'concluido') and (primeira_origem is not null or ultima_origem is not null)`.
5. Na mesma transação: `select u.id from usuario u join profissional p on p.usuario_id = u.id where lower(u.email) = $1 and u.tipo = 'profissional' and u.situacao = 'ativo'`. Achou → `insert into pedido_senha (id, usuario_id, situacao, primeira_origem, ultima_origem) values ($id, $usuario, 'aberto', $origem, $origem) on conflict (usuario_id) where situacao in ('aberto', 'aprovado') do update set vezes = pedido_senha.vezes + 1, ultimo_pedido_em = now(), ultima_origem = excluded.ultima_origem`, com `$id = randomUUID()`. A situação, `decidido_por` e `decidido_em` nunca mudam por um pedido anônimo.
6. Commit. Responde 202 `{ mensagem: MENSAGEM_PEDIDO }`.

Convite pendente, bloqueado, cidadão, administrador e e-mail desconhecido seguem o mesmo caminho e não abrem pedido.

**`listarPedidosSenha(autorizacao, deps)`** — `exigirGestao`. Devolve até 200 linhas, abertos primeiro, depois aprovados, depois o resto, e dentro de cada grupo `ultimo_pedido_em desc`:
`{ id, profissionalId, nome, email, unidade, situacao, abertoEm, ultimoPedidoEm, vezes, primeiraOrigem, ultimaOrigem, conferencia, decididoPor (nome ou null), decididoEm, concluidoEm, suspeitosAntes }`, datas em ISO 8601. `suspeitosAntes` é o número de pedidos `suspeito` do mesmo `usuario_id` além deste.

**`aprovarPedidoSenha({ autorizacao, id, corpo }, deps)`** — `exigirGestao`. `conferencia` = `corpo.conferencia` aparado; menos de 3 ou mais de 200 caracteres → 400 `MENSAGEM_SEM_CONFERENCIA`. Numa transação: `select ... from pedido_senha ps join usuario u on u.id = ps.usuario_id join profissional p on p.usuario_id = u.id where ps.id = $1 for update of ps`. Sem linha → 404 `Pedido não encontrado.` `situacao` fora de `aberto` e `aprovado` → 409 `O pedido já foi decidido.` `u.tipo <> 'profissional'` ou `u.situacao <> 'ativo'` → 409 `O profissional não está ativo.` Gera `senhaTemporaria()`. Chama `definirSenhaTemporaria(conta_id, senha)`, que faz `PUT /v1/contas/:id/senha` com `temporaria: true` e já encerra todas as sessões da conta; erro → rollback e 502 `Não foi possível atualizar o login.`, e o pedido fica como estava. Atualiza `situacao = 'aprovado', conferencia, decidido_por = ator, decidido_em = now()`. Na mesma transação, grava na auditoria (ficha `profissional`, `ficha_id` = id do profissional, `acao` `editar`, autor = ator): `senha_temporaria` com os dois valores nulos e `pedido_senha` da situação anterior para `aprovado`. Commit. Responde 200 `{ senhaTemporaria }` com o cabeçalho `Cache-Control: no-store`. Se o processo cair entre a troca na conta e o commit, o pedido continua como estava e o administrador aprova de novo; a senha anterior já não vale.

**`marcarPedidoSuspeito({ autorizacao, id }, deps)`** — `exigirGestao`. Mesmo `select ... for update of ps`. 404 igual. Só `aberto`; outra situação → 409 `O pedido já foi decidido.` Atualiza `situacao = 'suspeito', decidido_por, decidido_em`. Na mesma transação, auditoria `pedido_senha` de `aberto` para `suspeito`. Não chama o serviço de autenticação. Responde 200 com o pedido no formato da lista.

A gravação da auditoria usa uma função local que recebe o cliente da transação, com as mesmas colunas de `gravarAuditoria` em `profissionais.service.ts:262-276` e `acao` `editar`.

### Controller `services/api/src/senha/pedidos.controller.ts` (novo)

Mesmo padrão de `profissionais.controller.ts:72-81` (`chamar` traduz `ErroHttp` em `{ mensagem }`).
- `POST /senha/esqueci` — público. `@Headers("content-type")` diferente de `application/json` (aceita `; charset=...`) → 415 `{ mensagem: "Envie JSON." }`, antes de qualquer outra coisa. `@Body() corpo`, `@Ip() ip`. `@HttpCode(202)`.
- `GET /pedidos-senha` — `gestao`.
- `POST /pedidos-senha/:id/aprovar` — `gestao`, corpo `{ conferencia }`, `@HttpCode(200)`, `@Header("Cache-Control", "no-store")`.
- `POST /pedidos-senha/:id/suspeito` — `gestao`, `@HttpCode(200)`.

`services/api/src/app.module.ts` registra o controller. `services/api/src/main.ts`: `app.set("trust proxy", Number(process.env.API_TRUST_PROXY ?? 0))` via `app.getHttpAdapter().getInstance()`; com 0, `req.ip` é o IP do socket. `services/api/docker-compose.yml` declara `API_TRUST_PROXY: "0"`.

### Conclusão no `GET /eu`

`services/api/src/eu.ts`: depois do bloco do convite, se `situacao === 'ativo'` e existe `pedido_senha` `aprovado` do `sessao.usuarioId`, lê `lerAcoesRequeridas`, que devolve uma pendência enquanto `senhaTemporaria` é true na conta. Falha → 502 `Não foi possível confirmar o login.`, nada muda. Sem senha temporária pendente → numa transação, `update pedido_senha set situacao = 'concluido', concluido_em = now() where id = $1 and situacao = 'aprovado'` e, se mudou uma linha e há ficha, auditoria `pedido_senha` de `aprovado` para `concluido` com o próprio usuário como autor. A resposta de `/eu` não muda de forma.

### api-client

`packages/api-client/src/senha.ts` (novo), exportado em `packages/api-client/src/index.ts`: `listarPedidosSenha(base, token)`, `aprovarPedidoSenha(base, token, id, conferencia)`, `marcarPedidoSuspeito(base, token, id)` e o tipo `PedidoSenha` (os campos da lista). Usam o `pedir` de `profissionais.ts:36-60`, que passa a ser exportado. O atendimento não usa o api-client (`apps/atendimento/package.json` não depende dele); a tela do atendimento usa `fetch` direto, como `entrar/page.tsx`.

### Atendimento

- `apps/atendimento/app/page.tsx`: dois links abaixo do parágrafo: `Entrar` (`/entrar`) e `Esqueci a senha` (`/esqueci-senha`).
- `apps/atendimento/app/esqueci-senha/page.tsx` (novo, client): título `Esqueci a senha`, campo `E-mail` (`type="email"`, obrigatório), botão `Pedir senha nova`. Envia `POST ${NEXT_PUBLIC_API_URL ?? "http://localhost:4010"}/senha/esqueci` com `content-type: application/json` e `{ email }`. Enquanto envia, botão desabilitado. 202 → troca o formulário pela `mensagem` da resposta e o link `Voltar` para `/`. 400, 415 ou 429 → mostra a `mensagem` e mantém o formulário. Falha de rede ou corpo ilegível → `A API ainda não respondeu.`

### Gestão

- `apps/gestao/app/cadastros/profissionais/page.tsx`: ao carregar a lista, chama também `listarPedidosSenha`; mostra o link `Pedidos de senha (N)` ao lado de `Novo profissional`, com N = pedidos `aberto`. Falha dessa chamada → o link aparece sem número.
- `apps/gestao/app/cadastros/profissionais/pedidos-senha/page.tsx` (novo, client): usa `useSessao` e `esquecerToken`, com o mesmo tratamento de 401 e 403 de `page.tsx:16-43`. Tabela com Nome, E-mail, Unidade, Pedido em (`ultimoPedidoEm`), Vezes, Origem (`ultimaOrigem`, e `primeiraOrigem` quando diferente), Suspeitos antes, Situação, Conferência, Decidido por e Concluído em. Datas com `toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })`. Rótulos da situação: `Aberto`, `Aprovado`, `Suspeito`, `Concluído`.
  - Linha `aberto`: campo `Como conferiu a identidade` (obrigatório), botões `Aprovar e gerar senha` e `Marcar como suspeito`.
  - Linha `aprovado`: o mesmo campo e o botão `Gerar outra senha`.
  - Depois de gerar, mostra no topo a senha, `Esta senha não aparece de novo. Entregue pessoalmente ao profissional, depois de conferir o documento com foto.` e `${NEXT_PUBLIC_ATENDIMENTO_URL ?? "http://localhost:3012"}/entrar`; a lista recarrega.
  - Depois de marcar suspeito: `Pedido marcado como suspeito. Fale com a unidade do profissional antes de aprovar um novo pedido dele.`
  - Erro → `mensagem`. Visitar a página sem token leva ao login e volta para `/cadastros/profissionais`, porque `sessao.ts` tem um redirect só.

## File Change Summary

| Arquivo | Mudança |
|---|---|
| `services/api/db/002_pedido_senha.sql` | novo: `pedido_senha`, índice parcial, `tentativa_senha` |
| `services/api/src/db/migrate.ts` | lista de versões; `caminhoDoSql` por nome |
| `services/api/src/auth/autenticacao.ts` | timeout de 10 s em `pedir` e `enviar` |
| `services/api/src/senha/pedidos.service.ts` | novo: pedir, listar, aprovar, suspeito |
| `services/api/src/senha/pedidos.controller.ts` | novo: quatro rotas |
| `services/api/src/app.module.ts` | registra o controller |
| `services/api/src/main.ts` | `trust proxy` por `API_TRUST_PROXY` |
| `services/api/docker-compose.yml` | `API_TRUST_PROXY: "0"` |
| `services/api/src/eu.ts` | conclusão do pedido aprovado |
| `services/api/test/senha.test.ts` | novo: casos do plano de testes |
| `services/api/test/profissionais.test.ts` | teste da migração confere a 002 |
| `packages/api-client/src/senha.ts` | novo |
| `packages/api-client/src/profissionais.ts` | exporta `pedir` |
| `packages/api-client/src/index.ts` | exporta o módulo novo |
| `apps/atendimento/app/page.tsx` | links Entrar e Esqueci a senha |
| `apps/atendimento/app/esqueci-senha/page.tsx` | novo |
| `apps/gestao/app/cadastros/profissionais/page.tsx` | link Pedidos de senha com contador |
| `apps/gestao/app/cadastros/profissionais/pedidos-senha/page.tsx` | novo |

## Migrations & compatibilidade

Uma migration aditiva: duas tabelas e um índice novos, nenhuma coluna alterada, nada apagado. Não converte dado existente. A mudança em `migrate.ts` mantém a 001 idempotente; um banco que já tem a 001 aplica só a 002. Sem janela de risco: nenhuma rota existente muda de contrato.

## Rollback

Reverter a PR tira as rotas e as telas. As tabelas ficam inertes. Para limpar: `drop table pedido_senha; drop table tentativa_senha; delete from schema_migracao where nome = '002_pedido_senha.sql';`. Senhas já emitidas continuam válidas na conta de autenticação como qualquer senha temporária. Nada mais a desfazer.

## Verificação pós-deploy

No banco `todasaude`, depois do bootstrap:

```sql
select nome from schema_migracao where nome = '002_pedido_senha.sql';
select count(*) from pedido_senha;
```

A primeira devolve uma linha. Depois, com um profissional ativo de teste e em janela anônima: `POST /senha/esqueci` responde 202; `select situacao, vezes from pedido_senha p join usuario u on u.id = p.usuario_id where u.email = '<e-mail>'` devolve `aberto`, `1`; a senha antiga ainda entra; a lista da gestão mostra `Pedidos de senha (1)`. Aprovar na gestão → `aprovado`; a senha antiga não entra mais e um token anterior responde 401 em `GET /v1/sessoes/atual`; entrar com a aleatória funciona e `GET /v1/contas/:id` mostra `senhaTemporaria: true` até a troca (a definir no serviço de autenticação); depois da troca, `GET /eu` deixa a linha `concluido`. `select count(*) from auditoria where campo = 'senha_temporaria' and (valor_anterior is not null or valor_novo is not null)` devolve 0.

## Plano de testes

Arquivo novo `services/api/test/senha.test.ts`, runner `node:test`, no mesmo molde de `services/api/test/profissionais.test.ts`: banco real pela `DATABASE_URL` com host `127.0.0.1`, falso de `PortasAutenticacao` injetado (com registro de chamadas), Nest de teste escutando em porta livre. Limpeza por prefixo de `conta_id` `teste-senha-%` e por `origem` `teste-%` em `tentativa_senha`. As funções de normalização da origem são exportadas e testadas sem banco.

- **C1**
  - e-mail de profissional ativo → 202, `mensagem` igual a `MENSAGEM_PEDIDO`, uma linha `aberto` com `vezes = 1` e as duas origens preenchidas; o falso não recebeu `definirSenhaTemporaria`.
  - o mesmo e-mail em maiúsculas de novo → 202, ainda uma linha, `vezes = 2`.
  - e-mail desconhecido, profissional `convite_pendente`, profissional `bloqueado` e o e-mail do administrador → 202 com o mesmo corpo, nenhuma linha nova.
  - cada uma dessas respostas, e a 429, leva 500 ms ou mais.
  - corpo sem `email` → 400 `Informe o e-mail.`; corpo `application/x-www-form-urlencoded` → 415 `Envie JSON.`
  - com 5 tentativas da mesma origem inseridas em `tentativa_senha` nos últimos 15 minutos → 429 `MENSAGEM_LIMITE`; com as 5 tentativas há 16 minutos → 202.
  - normalização: `::ffff:10.0.0.1` → `10.0.0.1`; `2001:db8:1:2:3:4:5:6` e `2001:db8:1:2:ffff::1` → a mesma origem.
  - pedido `suspeito` decidido há 91 dias tem as origens apagadas no próximo pedido de qualquer e-mail.
- **C2**
  - token `gestao` aprova com `conferencia` → 200 com `senhaTemporaria` de 16 caracteres do alfabeto e `Cache-Control: no-store`; o falso registrou `definirSenhaTemporaria` com o mesmo `conta_id` e senha temporária (na conta real, essa chamada encerra as sessões); pedido `aprovado` com `decidido_por` e `conferencia`; auditoria com `senha_temporaria` (nulos) e `pedido_senha` `aberto`→`aprovado`; nenhuma coluna de `pedido_senha` nem de `auditoria` contém a senha.
  - aprovar sem `conferencia` → 400 `MENSAGEM_SEM_CONFERENCIA`, nenhuma chamada ao falso.
  - aprovar de novo o pedido `aprovado` → 200 com outra senha; o falso registrou a segunda troca.
  - novo pedido anônimo para o profissional com pedido `aprovado` → a linha continua `aprovado`, com o mesmo `decidido_por`, e `vezes` somado.
  - falso falhando em `definirSenhaTemporaria` → 502 e o pedido continua `aberto`, sem auditoria nova.
  - profissional que virou `bloqueado` depois do pedido → aprovar responde 409 `O profissional não está ativo.`
  - marcar suspeito → 200, `suspeito`, nenhuma chamada ao falso, auditoria `aberto`→`suspeito`; aprovar ou marcar suspeito de novo → 409 `O pedido já foi decidido.`; novo pedido do mesmo profissional abre outra linha e a lista mostra `suspeitosAntes = 1`.
  - token `medicina` em listar, aprovar e suspeito → 403 `Sem permissão para cadastrar profissional.`; sem Bearer → 401 `Sessão inválida.`; id inexistente → 404 `Pedido não encontrado.`
- **C3**
  - com pedido `aprovado` e `lerAcoesRequeridas` devolvendo uma pendência (senha temporária pendente), `GET /eu` mantém `aprovado`.
  - com `[]` (sem pendência), `GET /eu` passa a `concluido`, preenche `concluido_em` e grava a auditoria com o próprio usuário como autor; `GET /pedidos-senha` mostra `concluidoEm`; aprovar responde 409.
  - com `lerAcoesRequeridas` falhando → 502 `Não foi possível confirmar o login.` e o pedido continua `aprovado`.
- **Migração**: no teste existente de `profissionais.test.ts`, `migrar` duas vezes deixa uma linha `002_pedido_senha.sql` em `schema_migracao` e as tabelas existem.

As telas não têm teste automatizado: o repo não tem Playwright nem teste de componente no atendimento. O QA percorre `/esqueci-senha`, o contador na lista de profissionais e `/cadastros/profissionais/pedidos-senha` com o ambiente de pé, seguindo a Verificação pós-deploy.

## Technical Decisions

- **Gerar a senha só na aprovação.** Decidido por edi2117 em 13/12/2026, depois do parecer de arquiteto e segurança. Descartados: senha na tela de quem pediu (tomada de conta) e envio por e-mail (exige SMTP, infraestrutura nova; vira outro card se for pedido).
- **Pedido anônimo nunca muda a situação.** Só soma `vezes`, `ultimo_pedido_em` e `ultima_origem`. Descartado: reabrir pedido aprovado, porque deixava quem sabe o e-mail fazer a gestão trocar de novo a senha que o profissional acabou de criar (painel, seg-1 e arq-7).
- **Gerar outra senha em pedido aprovado.** Cobre o administrador que perdeu a senha antes de entregar. Só a gestão faz isso, com a conferência informada de novo.
- **Conferência obrigatória na aprovação.** O administrador escreve como conferiu a identidade, e o texto fica no pedido. Não impede um administrador mal-intencionado de trocar a senha de um profissional; o risco é aceito porque o papel `gestao` já cria e edita profissionais, o workspace não tem segundo humano, e cada troca fica com autor, data e conferência na auditoria e na lista. Descartado: aprovação por dois administradores (não há segundo humano declarado).
- **Tabela própria `pedido_senha`, não só linhas de auditoria.** O pedido tem estado e a gestão filtra por ele; a `auditoria` é de fichas e exige `ficha_id`. Descartado: guardar o pedido como `auditoria` com `campo` especial, porque o e-mail desconhecido não tem ficha.
- **Pedido anônimo não entra na auditoria.** Só decisões e conclusão entram, na mesma transação da mudança.
- **Limite por origem em Postgres, com trava.** 5 pedidos por origem em 15 minutos, `pg_advisory_xact_lock` para não deixar rajada passar, IPv6 agrupado por /64. Descartados: Redis (a API não tem cliente Redis; seria dependência nova) e limite em memória (some no restart). Não há limite por conta porque um pedido repetido não troca a senha.
- **IP do socket por padrão, `trust proxy` por variável.** Na dev o limite pode valer para a máquina inteira (ponto aberto 5), o que é aceito. Produção declara `API_TRUST_PROXY` conforme a topologia.
- **Origem guardada por 90 dias depois da decisão.** É dado pessoal; serve para a gestão julgar o pedido e some depois. A primeira e a última origem ficam separadas para o pedido legítimo posterior não apagar a do atacante.
- **Mesma resposta e tempo mínimo de 500 ms em toda resposta depois da validação.** Inclui 429 e erro 500. O 400 de e-mail vazio e o 415 não dependem da conta.
- **Só JSON na rota pública.** O 415 obriga o preflight de CORS e impede que outro site faça o navegador do visitante enviar pedidos.
- **Suspeito só fecha o pedido.** A senha atual nunca foi trocada, então não há o que reverter. Descartado: bloquear a conta, porque daria a qualquer pessoa um jeito de tirar um profissional da estação. A lista mostra quantos suspeitos o profissional já teve.
- **Encerrar as sessões na aprovação, na mesma chamada da troca.** `PUT /v1/contas/:id/senha` troca a senha e encerra todas as sessões da conta; não há chamada separada de logout, e o serviço de autenticação não tem endpoint de logout por conta. O token é opaco e a API o confere no serviço a cada `verificarToken`, então o token antigo deixa de valer junto com a senha antiga.
- **Transação com `for update of ps` durante a chamada ao serviço de autenticação, com timeout de 10 s.** Serializa duas aprovações simultâneas; o timeout impede que um serviço lento prenda a conexão.
- **Link na home do atendimento, não na tela de login.** O login é um formulário próprio em `apps/atendimento/app/entrar/page.tsx`, que chama `POST {NEXT_PUBLIC_AUTENTICACAO_URL}/v1/sessoes`. Descartados: recuperação por e-mail (o serviço de autenticação não tem SMTP) e `POST /v1/senha/redefinir`, que só existe com `RECUPERACAO_DIRETA` em dev e não confere identidade.
- **Página de pedidos dentro de `cadastros/profissionais`.** Reaproveita `useSessao` e `sessao.ts` sem mexer no redirect fixo. O contador fica na página para onde o login volta.
- **403 com a frase atual do guard.** `exigirGestao` responde `Sem permissão para cadastrar profissional.` (`guard.ts:30`) e a tela mostra `SEM_PERMISSAO`. Trocar a frase muda todas as rotas da gestão; fica fora.
- **Fora desta spec, para um card de endurecimento do serviço de autenticação:** bloqueio por tentativas de login (brute force, lockout) e troca da senha pelo próprio profissional (ambos a definir no serviço de autenticação). Também fora: expiração automática da senha temporária (exigiria um job), esqueci a senha do paciente (#25, #26) e de contas da gestão.

## Pareceres do painel

Executor: `cursor-task` (substituto; Claude CLI indisponível — `claude -p` respondeu `Not logged in`). Spec sensível. Três papéis em paralelo, contexto novo, só leitura.

| Papel | Veredito | Achados e destino |
|---|---|---|
| produto | Aprovar com ajustes | pm-1 contador → aplicado (C2, Gestão). pm-2 o que fazer depois → aplicado (`MENSAGEM_PEDIDO`, texto do suspeito). pm-3 IP → aplicado (`API_TRUST_PROXY`, ponto aberto 5). pm-5 senha perdida → aplicado (gerar outra senha). pm-6 URL fixa → aplicado (`NEXT_PUBLIC_ATENDIMENTO_URL`). pm-8 link só na home → aplicado no C1. pm-9 formato de data → aplicado. pm-4 e pm-7 → card de endurecimento do serviço de autenticação. pm-10 frase do 403 → não aplicado, ver decisões. pm-11 → resolvido pelo contador. |
| arquiteto | Aprovar com ajustes | arq-1 limite global → aplicado (`trust proxy` por variável, ponto aberto 5). arq-2 prova do logout → aplicado (token anterior responde 401 depois da aprovação). arq-3 api-client → aplicado (atendimento com `fetch` direto, `pedir` exportado). arq-4 auditoria → aplicado (na transação; queda descrita). arq-5 → aplicado (`for update of ps`, timeout 10 s). arq-6 → aplicado (advisory lock). arq-7 → aplicado. arq-8 → aplicado (409 profissional não ativo). arq-9 autoaprovação → removida (nunca dispara; o ator é sempre administrador). arq-10 → aplicado (`randomUUID()`; dependência da `feat/24-login` no ponto aberto 4). arq-11 → aplicado (ponto aberto 5). |
| seguranca | Aprovar com ajustes | seg-1 reabrir aprovado → aplicado (bloqueante). seg-2 → aplicado (advisory lock, IPv6 /64, topologia no ponto aberto 5). seg-3 → aplicado (415 sem JSON). seg-4 → aplicado (piso em toda resposta depois da validação). seg-5 risco interno → aplicado em parte (conferência obrigatória e auditada) e risco residual aceito, ver decisões. seg-6 expiração → fora (exige job). seg-7 → aplicado (`no-store`); XSS da gestão é risco geral do `sessionStorage`, fora. seg-8 → aplicado (primeira e última origem, 90 dias). seg-9 → aplicado (`suspeitosAntes`). seg-10 → card de endurecimento do serviço de autenticação. |

Nenhum achado `alta` de produto ou segurança ficou contestado por outro papel.

## Coding Standards

Seguir o molde de `profissionais.service.ts` e `profissionais.controller.ts`: funções de serviço com `deps`, `ErroHttp` com mensagem em pt-BR, `{ mensagem }` em todo 4xx e 5xx, `pool.query` com parâmetros, transação explícita com `begin`/`commit`/`rollback`. Telas no molde de `apps/gestao/app/cadastros/profissionais/page.tsx`, sem biblioteca nova. A senha nunca vai para `console`, auditoria ou banco. Nada além do especificado.
