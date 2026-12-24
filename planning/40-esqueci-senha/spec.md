# Esqueci a senha no atendimento, com conferência da gestão — Spec

Versão de 24 dez 2026, para `origin/dev` em `003d145`. Substitui a de 13 dez 2026, escrita para `main` em `cbdc573`.

## References
- Card: [#40](https://github.com/edi2117/toda-saude/issues/40) — repo `edi2117/toda-saude`
- Entrega da senha: https://github.com/edi2117/toda-saude/issues/40#issuecomment-7678626187
- Alinhamento com a `dev` e painel R2b: https://github.com/edi2117/toda-saude/issues/40#issuecomment-8039574987
- Card irmão: [#104](https://github.com/edi2117/toda-saude/issues/104), que entrega a homepage, o login e a primeira senha do atendimento
- PRD: não há

## Execution
- Repo: `edi2117/toda-saude` (worktree `toda-saude-40-esqueci-senha/`)
- Base branch: `dev`
- Feature branch: `feat/40-esqueci-senha-dev` (branch nova porque `feat/40-esqueci-senha` já tem a PR #47 mergeada só com a spec antiga)
- **Ordem de entrega: a PR deste card só entra na `dev` depois do #104.** Autenticação, API, api-client e gestão podem ser implementados antes. As telas do atendimento e o QA do C3 começam com `origin/dev` já contendo o #104, trazido por merge para a feature branch. Checagem: `git grep -n 'atendimento/senha' origin/dev -- services/api/src` devolve a rota. Basta ali a rota e `/entrar/primeira-senha`; a estação completa não é necessária. Sem a rota, a implementação dessas partes para e avisa. O motivo está em Technical Decisions.

## Requisitos & critérios de aceite

**C1 — Pedir no atendimento não troca nada, não revela nada e diz o que fazer.**
Dado qualquer e-mail, quando alguém envia o formulário de `/esqueci-senha` (link em `/` e em `/entrar` do atendimento), a API responde 202 com o mesmo corpo e leva pelo menos 500 ms, exista a conta ou não. A mensagem manda procurar a gestão responsável pela unidade, com documento com foto. Para um profissional com `usuario.situacao = 'ativo'`, abre um pedido em `pedido_senha`, ou soma ao pedido em curso sem mudar a situação dele. A senha atual continua valendo. A partir do sexto pedido da mesma origem em 15 minutos, a resposta é 429.

**C2 — A gestão vê o pedido, confere, e só a aprovação gera a senha.**
Dado um pedido aberto, a lista de profissionais da gestão mostra `Pedidos de senha (N)`, com N pedidos à espera (abertos, ou aprovados e pedidos de novo depois da aprovação), e a tela de pedidos mostra conta, data, hora e origem. Quando um admin ou gestor aprova informando como conferiu a identidade, a API grava uma senha aleatória de 16 caracteres, temporária, encerra as sessões da conta e devolve a senha uma vez. O pedido passa a `aprovado`. Enquanto o pedido está aprovado e não concluído, dá para gerar outra senha. Marcar como suspeito fecha o pedido e nada muda na conta. Pedido suspeito ou concluído responde 409. A senha não é gravada no Postgres da API nem aparece em log ou auditoria.

**C3 — O profissional cadastra a senha nova e o pedido fecha.**
Dado um pedido aprovado, quando o profissional entra com a senha aleatória, o atendimento o leva para `/entrar/primeira-senha` e ele não chega a `/estacao` antes de cadastrar a senha nova (telas e rota do #104). Ao entrar com a senha nova, o primeiro `GET /eu` passa o pedido a `concluido`, e a gestão vê a data e a hora da conclusão.

**C4 — Cada gestor só alcança pedidos do próprio cliente.**
Dado um gestor do cliente A, `GET /pedidos-senha` não traz pedido de profissional do cliente B, e aprovar ou marcar como suspeito um pedido do cliente B responde 404 `Pedido não encontrado.` sem gravar nada nem chamar a autenticação. O admin vê todos. Nenhuma rota de pedido alcança conta `admin`, `gestor` ou `paciente`. Token de profissional ou de paciente responde 403.

**C5 — A redefinição direta não contorna a conferência.**
Dado o login de uma conta com papel `medicina`, `enfermagem`, `odontologia` ou `apoio`, `POST /v1/senha/redefinir` do serviço de autenticação responde 401 `Login ou senha não conferem.` e a senha não muda, mesmo com `RECUPERACAO_DIRETA` ligada. Vale para qualquer papel que não seja `cidadao`: só o paciente continua podendo redefinir por ali. Quem ainda está em `convite_pendente` e perdeu a senha temporária não fica trancado: na ficha dele, a gestão tem o botão `Gerar senha temporária`, que mostra a senha nova uma vez.

## Premissas medidas

Ambiente: containers locais do compose, que montam a worktree da `dev`, e o banco `todasaude` local (PostgreSQL 16.9). Todas medidas em 24 dez 2026. A conta e o banco de teste foram apagados no fim.

| Premissa | Prova | Resultado |
|---|---|---|
| Senha temporária marca a conta e derruba as sessões | conta descartável `medicina`: `POST /v1/sessoes`, `PUT /v1/contas/:id/senha` com `temporaria: true`, `GET /v1/sessoes/atual` com o token antigo | 200 antes, 401 depois; a senha antiga não entra; `senhaTemporaria: true` |
| O bypass existe | `POST /v1/senha/redefinir` sem token, para essa conta `medicina` com senha temporária | 201 `{"ok":true}`; a senha mudou e `senhaTemporaria` virou `false` |
| Trocar pela definitiva limpa a marca e derruba a sessão | `PUT /v1/contas/:id/senha` com `temporaria: false` | senha igual à temporária: 400 `senha_repetida`; senha diferente: 200, `senhaTemporaria: false`, sessão anterior 401 |
| O profissional ainda não tem rota para trocar a senha na `dev` | `PUT localhost:4010/atendimento/senha` | 404; o #104 cria essa rota |
| As rotas deste card não existem | `POST /senha/esqueci`, `GET /pedidos-senha`, `localhost:3012/esqueci-senha` | 404 nas três |
| O IP que a API vê na dev é o gateway do Docker | conexão aberta do host para a 4010 e leitura de `/proc/net/tcp*` no container | `172.21.0.1`, gateway da rede `todasaude` |
| O migrador descobre a 011 e ignora o `.down.sql` | leitura de `services/api/src/db/migrate.ts:7,161-170`; `select nome from schema_migracao` | padrão `^\d{3}_[a-z0-9_]+\.sql$`; a última aplicada é `010_cliente.sql` |
| O SQL da 011 é válido e o índice de limpeza é usado | DDL, dois upserts e `explain` num banco descartável, com `enable_seqscan = off` | uma linha com `vezes = 2` e as duas origens; `Bitmap Index Scan on pedido_senha_origem_a_limpar` |
| `lock_timeout` limita a espera na rota pública | banco descartável, com outra sessão segurando as travas: `set local lock_timeout = '200ms'` | erro `55P03` em cerca de 200 ms no upsert sobre linha travada e na checagem da FK com `usuario` travado |
| `usuario.email` está em minúsculas e nenhuma ficha de profissional pertence a outro perfil | duas contagens no banco local | 0 e 0, mas o banco local só tem 2 usuários, ambos admin. A garantia vem do código: `criar.ts` e `usuarios.service.ts:170` gravam em minúsculas |

Não medido: valor de `API_TRUST_PROXY` em produção, porque este workspace não declara a topologia de produção. Nada no desenho depende dele na dev. Fora da dev, declarar e conferir o valor é condição de deploy (ver Verificação pós-deploy).

## Technical Overview

O pedido anônimo só grava uma linha em `pedido_senha`; não toca o serviço de autenticação. A gestão conta, lista, aprova ou marca como suspeito, sempre dentro do cliente do ator. A aprovação usa a porta `definirSenhaTemporaria`, que já existe e já encerra as sessões. A conclusão é detectada no `GET /eu`, como o convite. O serviço de autenticação muda em um ponto: `redefinirPeloLogin` só aceita `cidadao`. Nenhuma infraestrutura nova e nenhum e-mail.

## Implementation Details

### Migration `services/api/db/011_pedido_senha.sql`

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
  conferencia text check (conferencia is null or char_length(conferencia) between 3 and 200),
  decidido_por uuid references usuario (id),
  decidido_em timestamptz,
  concluido_em timestamptz,
  senha_incerta_em timestamptz
);

create unique index pedido_senha_um_em_curso
  on pedido_senha (usuario_id)
  where situacao in ('aberto', 'aprovado');

create index pedido_senha_usuario on pedido_senha (usuario_id);

create index pedido_senha_origem_a_limpar
  on pedido_senha (ultimo_pedido_em)
  where primeira_origem is not null or ultima_origem is not null;

create table tentativa_senha (
  id uuid primary key,
  origem text not null,
  quando timestamptz not null default now()
);

create index tentativa_senha_origem_quando on tentativa_senha (origem, quando);
create index tentativa_senha_quando on tentativa_senha (quando);
```

`services/api/db/011_pedido_senha.down.sql`:

```sql
drop table if exists tentativa_senha;
drop table if exists pedido_senha;
delete from schema_migracao where nome = '011_pedido_senha.sql';
```

`migrate.ts` não muda. O cliente do pedido não é copiado para a tabela: vem de `profissional.cliente_id`.

### Origem e proxy: `services/api/src/origem.ts` (novo)

- `normalizarOrigem(ip: string | undefined): string`. IPv4 fica inteiro. IPv4 mapeado em IPv6 (`::ffff:a.b.c.d`) vira o IPv4. IPv6 vira o prefixo /64: as quatro primeiras partes expandidas, em minúsculas e sem zeros à esquerda, seguidas de `::/64` (ex.: `2001:db8:1:2::/64`). A zona (`%eth0`) é descartada. Vazio ou inválido vira `desconhecida`. Usa `isIP` de `node:net`.
- `lerTrustProxy(valor: string | undefined): number`. `undefined` → `0`. Texto que não casa com `/^\d+$/`, inclusive vazio → lança `Error("API_TRUST_PROXY deve ser um inteiro maior ou igual a 0.")`. O resto → `Number(valor)`.

`services/api/src/main.ts`: `const trustProxy = lerTrustProxy(process.env.API_TRUST_PROXY)` na primeira linha de `bootstrap`, antes de `criarPool()`, para um valor inválido impedir a subida. Depois de criar o app: `app.getHttpAdapter().getInstance().set("trust proxy", trustProxy)`. A subida registra o valor efetivo com `Logger.log` (`trust proxy = <n>`). Com `0`, `req.ip` é o IP do socket. `services/api/docker-compose.yml` ganha `API_TRUST_PROXY: "0"`.

### Timeout em `services/api/src/auth/autenticacao.ts`

Os três `fetch` do arquivo (linhas 80, 143 e 155: `definirSenhaDefinitiva`, `pedir`, `enviar`) recebem `signal: AbortSignal.timeout(10_000)`. O timeout cai nos `catch` que já existem e vira 502; em `verificarToken`, vira `null`, como qualquer falha de rede hoje. Se o #104 já tiver posto um `signal` em algum deles (o rascunho dele usa 5 s em `pedir` e 10 s em `definirSenhaDefinitiva`), o valor que está na `dev` fica: ele é menor ou igual a 10 s, e o teste do #104 o confere. Nenhum `fetch` do arquivo pode ficar sem `signal`.

### Serviço `services/api/src/senha/pedidos.service.ts` (novo)

Constantes exportadas:
- `MENSAGEM_PEDIDO = "Se o e-mail for de um profissional ativo, o pedido foi registrado. Procure a gestão responsável pela sua unidade, com documento com foto, para receber a senha nova."`
- `MENSAGEM_LIMITE = "Muitas tentativas. Tente de novo em alguns minutos."`
- `MENSAGEM_SEM_EMAIL = "Informe o e-mail."`
- `MENSAGEM_SEM_CONFERENCIA = "Informe como a identidade foi conferida, em 3 a 200 caracteres."`
- `MENSAGEM_DOCUMENTO = "Não use números longos na conferência, como documento, telefone ou data com pontos."`
- `MENSAGEM_NAO_ENCONTRADO = "Pedido não encontrado."`
- `MENSAGEM_DECIDIDO = "O pedido já foi decidido."`
- `MENSAGEM_FECHAR_INCERTO = "A senha pode ter mudado. Gere outra antes de fechar o pedido."`
- `MENSAGEM_INCERTA = "Não foi possível confirmar a senha nova. Gere a senha de novo."`

**`pedirNovaSenha({ corpo, ip }, deps: { pool }, opcoes = { minimoMs: 500 })`**
1. `email` = `corpo.email`, se for string, aparado e em minúsculas. Vazio ou com mais de 254 caracteres → 400 `MENSAGEM_SEM_EMAIL`, sem espera e sem contar tentativa.
2. Marca o início. Daqui em diante, toda resposta (202, 429 ou erro) só sai quando `minimoMs` tiver passado, com a espera num `finally` depois de devolver a conexão ao pool.
3. Abre transação, faz `set local lock_timeout = '200ms'` (vale para o passo 6) e `select pg_try_advisory_xact_lock(915040, hashtext($1)) as livre`, com `$1 = normalizarOrigem(ip)`. `livre = false` → `rollback` e 429 `MENSAGEM_LIMITE` sem esperar: há outro pedido da mesma origem em curso.
4. Conta as tentativas da origem com `quando > now() - interval '15 minutes'`. Se forem 5 ou mais → `commit`, `logger.warn` com `{ evento: "limite_pedido_senha" }`, sem origem nem e-mail, e 429 `MENSAGEM_LIMITE`. Senão, insere a tentativa.
5. Limpeza, só para a tentativa aceita, com no máximo 500 linhas por comando e `for update skip locked` na subconsulta, para um pedido nunca esperar outro:
   - `delete from tentativa_senha where id in (select id from tentativa_senha where quando < now() - interval '1 day' limit 500 for update skip locked)`;
   - `update pedido_senha set primeira_origem = null, ultima_origem = null where id in (select id from pedido_senha where ultimo_pedido_em < now() - interval '90 days' and (primeira_origem is not null or ultima_origem is not null) limit 500 for update skip locked)`.
6. `savepoint pedido`. `select u.id from usuario u join profissional p on p.usuario_id = u.id where lower(u.email) = $1 and u.perfil = 'profissional' and u.situacao = 'ativo'`. Achou →
   `insert into pedido_senha (id, usuario_id, situacao, primeira_origem, ultima_origem) values ($1, $2, 'aberto', $3, $3) on conflict (usuario_id) where situacao in ('aberto', 'aprovado') do update set vezes = pedido_senha.vezes + 1, ultimo_pedido_em = now(), ultima_origem = excluded.ultima_origem`. Erro `55P03` → `rollback to savepoint pedido`, `logger.warn` com `{ evento: "pedido_senha_nao_registrado", usuarioId }`, e segue para o 202.
7. `commit` e `{ mensagem: MENSAGEM_PEDIDO }`. Erro → `rollback` e o erro sobe.

Convite pendente, bloqueado, paciente, gestor, admin e e-mail desconhecido passam pelos mesmos passos e não abrem pedido. O `55P03` do passo 6 só acontece quando a gestão está decidindo o pedido ou editando a ficha naquele instante. A resposta não muda, porque mudá-la revelaria que a conta existe. Um pedido anônimo nunca muda `situacao`, `decidido_por` nem `decidido_em`. `tentativa_senha` não guarda e-mail.

**Autorização das três rotas da gestão:** `exigirGestaoLocal(autorizacao, deps, "Sem permissão.")` e, em toda consulta, `escopoDoCliente(ator, "p", valores)` (`services/api/src/auth/guard.ts`), no molde de `profissionais.service.ts:180-185`. Toda consulta tem `join usuario u on u.id = ps.usuario_id and u.perfil = 'profissional'` e `join profissional p on p.usuario_id = u.id`.

**`listarPedidosSenha(autorizacao, deps)`** — devolve `{ aguardando, pedidos }`. `aguardando` é um `count(*)`, no mesmo escopo, dos pedidos `aberto` e dos que têm `pediuDeNovo`. `pedidos` tem até 200 linhas, na ordem `aberto`, `aprovado`, demais, e dentro de cada grupo `ultimo_pedido_em desc, id`. Cada linha:
`{ id, profissionalId, nome, email, unidade, clienteNome, situacao, abertoEm, ultimoPedidoEm, vezes, primeiraOrigem, ultimaOrigem, conferencia, decididoPor, decididoEm, concluidoEm, pediuDeNovo, senhaIncerta, suspeitosAntes }`. Datas em ISO 8601 ou `null`; `decididoPor` é o nome de quem decidiu ou `null`; `clienteNome` vem de `cliente`. `pediuDeNovo` é `ps.situacao = 'aprovado' and ps.ultimo_pedido_em > ps.decidido_em`, calculado no SQL. `senhaIncerta` é `ps.senha_incerta_em is not null`. `suspeitosAntes` é a contagem, em subconsulta, de outros pedidos `suspeito` do mesmo `usuario_id`, com `join profissional p2 on p2.usuario_id = ps2.usuario_id and p2.cliente_id = p.cliente_id`, para a contagem ficar presa ao mesmo cliente da linha.

**`aprovarPedidoSenha({ autorizacao, id, corpo }, deps)`**
1. Autorização. `id` que não é UUID → 404 `MENSAGEM_NAO_ENCONTRADO`.
2. `conferencia` = `corpo.conferencia` aparado; não string, menos de 3 ou mais de 200 caracteres → 400 `MENSAGEM_SEM_CONFERENCIA`. Se, depois de tirar pontos, traços e espaços, sobrar uma sequência de 6 ou mais dígitos → 400 `MENSAGEM_DOCUMENTO`.
3. Transação curta, antes de falar com a autenticação: o `select … for update of ps, u` e as checagens do passo 4; depois `update pedido_senha set senha_incerta_em = now() where id = $1` e `commit`. Se a API cair durante a aprovação, o pedido já está marcado, e a gestão não consegue fechá-lo como suspeito sem gerar outra senha.
4. Segunda transação: `begin`; `select ps.situacao, u.conta_id, u.situacao as usuario_situacao, p.id as profissional_id … where ps.id = $1 [and escopo] for update of ps, u`. A trava em `u` serializa com a edição da ficha e com a inativação: `atualizarConta`, na autenticação, regrava a linha inteira da conta, inclusive a senha, e uma edição simultânea poderia desfazer a senha nova. Sem linha → 404. `ps.situacao` fora de `aberto` e `aprovado` → 409 `MENSAGEM_DECIDIDO`. `usuario_situacao <> 'ativo'` → 409 `O profissional não está ativo.`
5. `senha = senhaTemporaria()` (`profissionais/criar.ts`).
6. `deps.portas.definirSenhaTemporaria(conta_id, senha)`.
7. `update pedido_senha set situacao = 'aprovado', conferencia = $2, decidido_por = $3, decidido_em = now(), senha_incerta_em = null where id = $1`.
8. Três linhas de auditoria, na mesma transação: `senha_temporaria` com os dois valores nulos; `pedido_senha` da situação anterior para `aprovado`; e `conferencia_senha` com o texto da conferência em `valor_novo`. Assim a conferência de cada aprovação fica guardada mesmo quando a gestão gera outra senha, e sobrevive ao down da migration. `commit`.
9. Devolve `{ senhaTemporaria: senha }`.

Qualquer erro nos passos 6 a 8 é resultado incerto, porque a autenticação pode ter trocado a senha: `rollback`; em `try/catch`, numa transação nova, o mesmo `update` de `senha_incerta_em`, porque outra aprovação pode tê-lo limpado, e uma linha de auditoria com campo `senha_temporaria_incerta` e valores nulos; `logger.warn` com `conta_id` e sem a senha; e 502 `MENSAGEM_INCERTA`. A situação do pedido não muda, e ele pode ser aprovado de novo.

**`marcarPedidoSuspeito({ autorizacao, id }, deps)`** — mesma autorização, mesma checagem de UUID e mesmo `select`, com `for update of ps`; sem linha → 404. Só `aberto` pode virar suspeito; outra situação → 409 `MENSAGEM_DECIDIDO`. Com `senha_incerta_em` preenchido → 409 `MENSAGEM_FECHAR_INCERTO`, porque a conta pode ter sido alterada. Grava `situacao = 'suspeito'`, `decidido_por`, `decidido_em` e a auditoria `pedido_senha` `aberto` → `suspeito`, na mesma transação. Não chama a autenticação. Devolve `{ situacao: "suspeito" }`.

A auditoria usa uma função local que recebe o cliente da transação, com as colunas de `gravarAuditoria` (`profissionais.service.ts:470-484`): ficha `profissional`, `ficha_id` = id do profissional, `acao` `editar`, autor = ator.

### Controller `services/api/src/senha/pedidos.controller.ts` (novo)

Classe `PedidosSenhaController`, `@Controller()` sem prefixo, com `POOL` e `PORTAS` e o mesmo `chamar()` de `gestao-senha.controller.ts:105-114`.
- `POST /senha/esqueci`: pública, `@HttpCode(202)`, `@Ip()`. `content-type` cujo tipo não é `application/json` (aceita `; charset=…`) → 415 `{ mensagem: "Envie JSON." }` antes de qualquer outra coisa.
- `GET /pedidos-senha`.
- `POST /pedidos-senha/:id/aprovar`: corpo `{ conferencia }`, `@HttpCode(200)`, `@Header("Cache-Control", "no-store")`.
- `POST /pedidos-senha/:id/suspeito`: `@HttpCode(200)`.

`services/api/src/app.module.ts` registra o controller logo depois de `RecuperacaoSenhaController`. A rota `/senha/esqueci` não colide com `/v1/senha/*`, que é a recuperação do paciente (`senha/recuperacao.controller.ts`) e não muda.

### Conclusão no `GET /eu`: `services/api/src/eu.ts`

Depois do bloco do convite, só quando `situacao === "ativo"` e existe `ficha`:
1. `select id, decidido_em::text as decidido_em from pedido_senha where usuario_id = $1 and situacao = 'aprovado'`. Sem linha → segue.
2. `lerAcoesRequeridas(sessao.contaId)`.
3. Sem `UPDATE_PASSWORD` → transação: `update pedido_senha set situacao = 'concluido', concluido_em = now() where id = $1 and situacao = 'aprovado' and decidido_em = $2::timestamptz`. Com uma linha mudada, auditoria `pedido_senha` `aprovado` → `concluido`, com o próprio usuário como autor, na mesma transação.

A conclusão é acompanhamento da gestão e não pode impedir a entrada: erro em qualquer desses três passos → `rollback`, se houver transação, `logger.warn` com `{ evento: "conclusao_pedido_senha", usuarioId }`, e o `/eu` responde normalmente. O pedido continua `aprovado`, e o próximo `/eu` conclui.

`decidido_em` vai e volta como texto porque o `Date` do JavaScript perde os microssegundos. A comparação impede que um `/eu` que leu a conta antes de a gestão gerar outra senha conclua o pedido novo. A resposta do `/eu` não muda.

Não há conclusão em `PUT /atendimento/senha`: essa rota encerra as sessões, então o profissional entra de novo e o login do #104 chama `GET /eu`. Um ponto só basta e não mexe no arquivo do #104.

### Senha do convite: `services/api/src/profissionais/`

`emitirSenhaTemporaria` (`profissionais.service.ts:355-378`) passa a abrir transação, ler a ficha com `for update of p, u`, chamar a porta e gravar a auditoria na mesma transação, no molde de `atualizarProfissional`. Contrato, mensagens e a regra do 409 não mudam. Sem a trava, salvar a ficha ao mesmo tempo poderia desfazer a senha mostrada. A rota (`profissionais.controller.ts:169`) ganha `@Header("Cache-Control", "no-store")`.

### Serviço de autenticação: `services/autenticacao/src/aplicacao/contas.ts`

Em `redefinirPeloLogin`, `if (conta.papel !== "cidadao") return false;` substitui a condição da linha 93. Cobre os quatro papéis profissionais e os dois da gestão, e recusa também papel novo ou desconhecido, porque `papel` é texto livre no serviço. O controller já responde 401 quando a função devolve `false`.

### api-client

`packages/api-client/src/senha.ts` (novo): tipo `PedidoSenha` (os campos de cada linha), `listarPedidosSenha(base, token)`, que devolve `{ aguardando, pedidos }`, `aprovarPedidoSenha(base, token, id, conferencia)` e `marcarPedidoSuspeito(base, token, id)`. Usa o `pedir` de `profissionais.ts:84`, que passa a ser exportado do arquivo. `index.ts` exporta as três funções e o tipo; `pedir` não sai no `index.ts`.

### Gestão

- `apps/gestao/app/cadastros/profissionais/page.tsx`: no mesmo efeito que carrega a lista, chama `listarPedidosSenha`. Ao lado de `Novo profissional`, um `Button asChild variant="outline" size="lg"` com link para `/cadastros/profissionais/pedidos-senha` e texto `Pedidos de senha (N)`, N = `aguardando`. Falha dessa chamada → `Pedidos de senha`, sem número e sem derrubar a lista.
- `apps/gestao/app/cadastros/profissionais/pedidos-senha/page.tsx` (novo, `"use client"`): `useSessao`, `Card`, `Table`, `Badge` e `Button` no molde de `profissionais/page.tsx`. 401 → `esquecerToken()` e `Sessão inválida.`; 403 e demais erros → a `mensagem` da resposta. Título `Pedidos de senha` e, abaixo, a frase fixa `Quem ainda não concluiu o convite não aparece aqui. Gere a senha na ficha do profissional.` Lista vazia → `Nenhum pedido de senha.`
  - Colunas: Nome, E-mail, Unidade, Cliente (só para admin, como em `profissionais/page.tsx:201`), Último pedido, Vezes, Origem (endereço de rede) (`ultimaOrigem`; quando a primeira é diferente, também `primeira: <primeiraOrigem>` e `Pedidos de redes diferentes. Confirme com o profissional se foi ele.`; `—` quando nula), Suspeitos antes, Situação, Conferência, Decidido por (nome e data), Concluído em, Ações. Datas com `toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })`. Rótulos: `Aberto`, `Aprovado`, `Suspeito`, `Concluído`. Com `pediuDeNovo`, um segundo selo `Pediu de novo`. Com `senhaIncerta`, o aviso `A senha pode ter mudado. Gere de novo.` e sem o botão de suspeito. Com 200 linhas em `pedidos`, a tela avisa `A lista mostra até 200 pedidos.`
  - `aberto`: campo `Como conferiu a identidade`, com a dica `Ex.: documento com foto, conferido na unidade. Não escreva o número do documento.`, e os botões `Aprovar e gerar senha` e `Marcar como suspeito`.
  - `aprovado`: o mesmo campo, vazio, e `Gerar outra senha`.
  - Os botões da linha ficam desabilitados durante o envio.
  - Senha gerada: bloco no topo com a senha, `Esta senha não aparece de novo. Entregue pessoalmente ao profissional, depois de conferir o documento com foto.` e o endereço `${NEXT_PUBLIC_ATENDIMENTO_URL ?? "http://localhost:3012"}/entrar`. A senha fica só no estado da página. A lista recarrega.
  - Suspeito: `Pedido marcado como suspeito. Fale com a unidade do profissional antes de aprovar um novo pedido dele.` A lista recarrega.
- `apps/gestao/app/(publico)/entrar/esqueci/formulario.tsx`, texto `lead`: `Esta tela só funciona no ambiente de desenvolvimento e só para login de paciente. O paciente recupera a senha pelo app. Profissional pede a senha nova em "Esqueci a senha", na entrada do atendimento. Admin e gestor pedem a quem opera o sistema.`
- `apps/gestao/app/cadastros/profissionais/[id]/page.tsx`: com `situacao === "convite_pendente"`, acima do formulário, o botão `Gerar senha temporária`, no molde de `gerarSenha` em `pacientes/[id]/page.tsx`. Chama `emitirSenhaTemporaria` do api-client, que já existe e já respeita o cliente do gestor. Mostra a senha uma vez, com `Esta senha não aparece de novo. Entregue pessoalmente ao profissional, depois de conferir o documento com foto.` Erro → `mensagem`; 401 e 403 como no resto da página. Outra situação → sem botão

A frase de `cadastros/profissionais/novo/page.tsx:124`, que manda o profissional para `/entrar/esqueci`, é trocada pelo #104 e não é tocada aqui. Se o #104 chegar à `dev` sem essa troca, este card a faz, com o texto `No primeiro acesso, a estação pede uma senha nova.`, e ajusta `apps/gestao/test/clientes.test.ts:119-122`.

### Atendimento (sobre o que o #104 entregar)

- `apps/atendimento/app/textos.ts`: `entrar.esqueci` vira `"Esqueci a senha"`; `home.esqueci: "Esqueci a senha"`; novo `esqueciSenha` com `kicker: "Acesso da equipe"`, `h1: "Esqueci a senha"`, `lead: "Informe o e-mail do seu cadastro. A gestão confere o pedido e entrega a senha nova pessoalmente."`, `email: "E-mail"`, `botao: "Pedir senha nova"`, `enviando: "Enviando…"`, `voltar: "Voltar ao login"`, `erroServico: "A API ainda não respondeu."`.
- `app/entrar/page.tsx`: o texto do rodapé vira link para `/esqueci-senha`. `app/page.tsx`: link `home.esqueci` para `/esqueci-senha` logo abaixo do botão principal, na classe `.link-btn`.
- `app/esqueci-senha/page.tsx` (novo, `"use client"`): mesmo layout de `/entrar` (`.login-screen`, `.login-card`, `.field`, `.login-error`, `.login-btn`, `.login-foot`). Campo `type="email"`, obrigatório, `autoComplete="username"`. Envia `POST ${NEXT_PUBLIC_API_URL ?? "http://localhost:4010"}/senha/esqueci` com JSON `{ email }` e `AbortSignal.timeout(15_000)`. 202 → o formulário dá lugar à `mensagem` da resposta, em `role="status"`, com `Voltar ao login`. Outro status com `mensagem` → mostra em `role="alert"` e mantém o formulário. Rede, timeout ou corpo sem `mensagem` → `erroServico`.
- `apps/atendimento/test/telas.test.ts`: a asserção do #104 que proíbe `esqueci-senha` no app vira a do link em `/` e `/entrar`.

Se os nomes de classes ou de arquivos do #104 mudarem antes do merge, vale o que estiver na `dev`: a tela usa a mesma casca de `/entrar`, e os textos ficam onde o #104 os guarda.

## File Change Summary

| Arquivo | Mudança |
|---|---|
| `services/api/db/011_pedido_senha.sql` | novo: duas tabelas e cinco índices |
| `services/api/db/011_pedido_senha.down.sql` | novo |
| `services/api/src/origem.ts` | novo: `normalizarOrigem`, `lerTrustProxy` |
| `services/api/src/main.ts` | `trust proxy` validado |
| `services/api/docker-compose.yml` | `API_TRUST_PROXY: "0"` |
| `services/api/src/auth/autenticacao.ts` | timeout nos três `fetch` |
| `services/api/src/senha/pedidos.service.ts` | novo |
| `services/api/src/senha/pedidos.controller.ts` | novo: quatro rotas |
| `services/api/src/app.module.ts` | registra o controller |
| `services/api/src/eu.ts` | conclui o pedido aprovado |
| `services/api/test/pedidos-senha.test.ts` | novo |
| `services/api/test/clientes-isolamento.test.ts` | rotas novas na varredura |
| `services/api/src/profissionais/profissionais.service.ts` | `emitirSenhaTemporaria` em transação, com trava |
| `services/api/src/profissionais/profissionais.controller.ts` | `no-store` na senha do convite |
| `services/autenticacao/src/aplicacao/contas.ts` | redefinição direta só para `cidadao` |
| `services/autenticacao/test/redefinir-gestao.spec.ts` | casos dos quatro papéis e de papel desconhecido; o caso de sucesso passa a `cidadao` |
| `packages/api-client/src/senha.ts` | novo |
| `packages/api-client/src/profissionais.ts` | exporta `pedir` |
| `packages/api-client/src/index.ts` | exporta o módulo novo |
| `apps/gestao/app/cadastros/profissionais/page.tsx` | link com contador |
| `apps/gestao/app/cadastros/profissionais/pedidos-senha/page.tsx` | novo |
| `apps/gestao/app/cadastros/profissionais/[id]/page.tsx` | botão `Gerar senha temporária` para convite pendente |
| `apps/gestao/app/(publico)/entrar/esqueci/formulario.tsx` | texto `lead` |
| `apps/gestao/test/pedidos-senha.test.ts` | novo |
| `apps/atendimento/app/textos.ts` | textos |
| `apps/atendimento/app/page.tsx` e `app/entrar/page.tsx` | link |
| `apps/atendimento/app/esqueci-senha/page.tsx` | novo |
| `apps/atendimento/test/telas.test.ts` | asserções do link e da tela |

## Migrations & compatibilidade

Uma migration aditiva: duas tabelas novas, nenhuma coluna existente alterada, nenhum dado convertido. O migrador a aplica no bootstrap, em transação. Não há janela de risco.

Duas mudanças de comportamento em rotas existentes:
- `POST /v1/senha/redefinir` passa de 201 para 401 em todo papel que não seja `cidadao`. Quem usa a rota é a tela `/entrar/esqueci` da gestão; o paciente segue igual.
- Chamadas da API à autenticação passam a desistir em até 10 s, com o 502 que já existe. O corte vale também para criar e editar login. Se a autenticação gravar e a resposta passar de 10 s, a API trata como falha: um cadastro pode deixar uma conta sem usuário local, e a edição pode deixar o e-mail novo só na autenticação. Isso já acontece hoje em queda de rede. O sintoma é 409 ao repetir o cadastro, com o log `Conta externa sem usuário local.` (`profissionais/criar.ts`). O reparo é `DELETE /v1/contas/:id` com a chave interna, no caso da conta sem usuário, ou salvar a ficha de novo, no caso da edição.

## Rollback

1. Reverter o merge da PR na `dev`, mantendo a proteção do C5 e o botão do convite, que não dependem do resto: depois de `git revert -m 1 --no-commit <sha-do-merge>`, rodar `git checkout <sha-do-merge> -- services/autenticacao 'apps/gestao/app/cadastros/profissionais/[id]/page.tsx' 'apps/gestao/app/(publico)/entrar/esqueci/formulario.tsx'` e só então commitar. As tabelas ficam inertes.
2. Só se for preciso remover as tabelas, e sempre depois do passo 1, rodar o down. O revert apaga o arquivo da árvore, então ele é lido do commit de merge: `git show <sha-do-merge>:services/api/db/011_pedido_senha.down.sql | psql -1 -v ON_ERROR_STOP=1 "$DATABASE_URL"`. Com o código ainda no ar, o migrador recriaria as tabelas na próxima subida e as rotas falhariam até lá. O down apaga o histórico de pedidos; a auditoria das decisões continua em `auditoria`.

Senhas temporárias já emitidas continuam valendo, e o profissional as troca pela rota do #104. Se a proteção do C5 também precisar sair, `RECUPERACAO_DIRETA` tem de ficar desligada.

## Verificação pós-deploy

Obrigatória: a spec é sensível. No ambiente da `dev`, com um profissional ativo de teste e um gestor do mesmo cliente:

1. `select nome from schema_migracao where nome = '011_pedido_senha.sql'` → uma linha.
2. Pedir em `/esqueci-senha` → a mensagem do C1. `select situacao, vezes from pedido_senha p join usuario u on u.id = p.usuario_id where u.email = '<e-mail>'` → `aberto`, `1`. A senha antiga ainda entra.
3. Na gestão, como gestor: `Pedidos de senha (1)`; aprovar → a senha aparece uma vez. A senha antiga não entra, e um token anterior responde 401 em `GET /v1/sessoes/atual`.
4. `POST localhost:4020/v1/senha/redefinir` com o login do profissional → 401.
5. Entrar no atendimento com a senha aleatória → `/entrar/primeira-senha`; abrir `/estacao` volta para lá. Trocar a senha e entrar de novo → `/estacao`, e a gestão mostra `Concluído` com data e hora.
6. Como gestor de outro cliente, o pedido não aparece na lista. Na ficha de um profissional em convite pendente, `Gerar senha temporária` mostra uma senha que entra no atendimento.
7. `select count(*) from auditoria where campo in ('senha_temporaria', 'senha_temporaria_incerta') and (valor_anterior is not null or valor_novo is not null)` → 0.

**Condição para qualquer ambiente fora da dev:** declarar `API_TRUST_PROXY` com o número de proxies à frente da API, conferir o valor no log de subida e fazer um pedido a partir de duas redes diferentes. `select distinct ultima_origem from pedido_senha` tem de trazer as duas origens reais, e um pedido com `X-Forwarded-For` forjado não pode criar uma terceira. `RECUPERACAO_DIRETA` tem de estar desligada: `POST /v1/senha/redefinir` responde 404. `AUTENTICACAO_CHAVE` tem de ser própria do ambiente, fora do repositório, e `/v1/contas` não pode ser alcançável pela rede pública: com a chave versionada, qualquer um troca senha sem passar pela conferência. São as mesmas condições da spec do #95 (`planning/95-cadastrar-cliente/spec.md:32`). Se trouxer o IP do proxy, cinco pedidos de qualquer pessoa bloqueiam o formulário para todos, e o deploy não segue.

Na dev, todos os navegadores da máquina têm a mesma origem (`172.21.0.1`), então o limite de 5 pedidos em 15 minutos vale para a máquina inteira. Para repetir o roteiro: `delete from tentativa_senha`, só no banco local.

## Plano de testes

`services/api/test/pedidos-senha.test.ts`, `node --test` a partir da raiz, no molde de `clientes-isolamento.test.ts`: banco descartável, `AppModule` compilado, falso de `PortasAutenticacao` que registra as chamadas, clientes A e B com um gestor e um profissional ativo cada, e um admin. O serviço é chamado direto quando o teste precisa variar o `ip`.

- **C1**
  - profissional ativo → 202, `MENSAGEM_PEDIDO`, uma linha `aberto`, `vezes = 1`, as duas origens iguais, nenhuma chamada às portas; o mesmo e-mail em maiúsculas → `vezes = 2`, uma linha.
  - desconhecido, `convite_pendente`, `bloqueado`, paciente, gestor e admin → 202, mesmo corpo, nenhuma linha nova.
  - cada 202 e o 429 levam 500 ms ou mais.
  - sem `email` → 400; `application/x-www-form-urlencoded` → 415.
  - cinco tentativas nos últimos 15 minutos → 429; as mesmas cinco há 16 minutos → 202; seis chamadas simultâneas da mesma origem → no máximo cinco 202, o resto 429, e no máximo cinco tentativas gravadas.
  - com outra conexão segurando a linha do pedido (`for update`), o pedido anônimo do mesmo e-mail responde 202 em menos de 1,5 s, com o mesmo corpo, e `vezes` não muda; com a trava da origem segurada, responde 429 no mesmo prazo.
  - pedido com `ultimo_pedido_em` há 91 dias perde as origens no pedido seguinte de outro e-mail; com 89 dias, mantém.
  - `normalizarOrigem`: `::ffff:10.0.0.1` → `10.0.0.1`; `2001:db8:1:2:3:4:5:6` e `2001:db8:1:2:ffff::1` → `2001:db8:1:2::/64`; `undefined` → `desconhecida`.
  - `lerTrustProxy`: `undefined` e `"0"` → 0; `"1"` → 1; `""`, `"true"`, `"-1"` e `"1.5"` lançam.
- **C2**
  - aprovar → 200, senha de 16 caracteres do alfabeto, `Cache-Control: no-store`, a porta chamada uma vez com o `conta_id` certo, pedido `aprovado` com autor e conferência, três linhas de auditoria; a senha não aparece em nenhuma coluna de `pedido_senha` e `auditoria` nem no log capturado.
  - `conferencia` ausente, com 2 ou com 201 caracteres, ou com `CPF 123.456.789-09` → 400, sem chamar a porta.
  - aprovar de novo com outra conferência → outra senha, e as duas conferências estão em `auditoria`; pedido anônimo sobre pedido `aprovado` → continua `aprovado`, mesmo `decidido_por`, `vezes` somado e `pediuDeNovo: true`; aprovar de novo devolve `pediuDeNovo` a `false`.
  - duas aprovações simultâneas → as duas chamadas à porta acontecem uma depois da outra, e a última senha devolvida é a última gravada.
  - com a porta de aprovação parada, `PATCH /profissionais/:id` da mesma pessoa só chama `atualizarLogin` depois que a aprovação termina.
  - porta falhando → 502 `MENSAGEM_INCERTA`, pedido `aberto`, uma linha `senha_temporaria_incerta`, nenhuma `senha_temporaria` e `senhaIncerta: true`; suspeito → 409 `MENSAGEM_FECHAR_INCERTO`; aprovar de novo → 200 e `senhaIncerta: false`.
  - dentro da chamada à porta, uma leitura por outra conexão já vê `senha_incerta_em` preenchido.
  - profissional bloqueado depois do pedido → 409.
  - suspeito → 200, nenhuma chamada à porta, auditoria; aprovar ou repetir → 409; um pedido novo abre outra linha com `suspeitosAntes = 1`.
  - id que não é UUID e UUID inexistente → 404.
- **C3**
  - pedido `aprovado` e `UPDATE_PASSWORD` pendente → `GET /eu` mantém `aprovado`.
  - sem pendência → `concluido`, `concluido_em` preenchido, auditoria com o próprio usuário; a lista mostra `concluidoEm`; aprovar → 409.
  - gestão gera outra senha entre a leitura do pedido e o `update` (o falso de `lerAcoesRequeridas` aprova de novo antes de devolver `[]`) → continua `aprovado`.
  - `lerAcoesRequeridas` falhando → `GET /eu` responde 200 com o corpo normal, e o pedido continua `aprovado`; no `/eu` seguinte, sem falha, conclui.
- **C4**
  - gestor A lista só o pedido de A, com `aguardando: 1`; admin lista os dois, com `clienteNome` e `aguardando: 2`; gestor A em aprovar e suspeito do pedido de B → 404, pedido intacto, nenhuma chamada à porta, nenhuma auditoria.
  - pedido inserido direto no banco para um usuário `gestor` com ficha de profissional → fora da lista e 404 na aprovação.
  - token `medicina` e token `cidadao` nas três rotas → 403; sem token → 401.
  - `clientes-isolamento.test.ts:1996`: `POST /senha/esqueci` entra em `EXCECOES`; as três rotas da gestão entram em `ROTAS_PERCORRIDAS`.
- **C5** — `npm test` em `services/autenticacao`: cada um dos quatro papéis e o papel desconhecido `profissional` → 401, e a senha antiga ainda entra. O caso de sucesso, que hoje usa esse papel desconhecido, passa a `cidadao`.
- **Senha do convite**: `POST /profissionais/:id/senha-temporaria` responde com `no-store`; com a porta parada, o `PATCH` da mesma ficha espera; a porta falhando não grava auditoria; os casos atuais de `profissionais.test.ts` e `clientes-isolamento.test.ts` seguem verdes.
- **Migration**: `migrar` duas vezes deixa uma linha `011_pedido_senha.sql`; o down apaga as duas tabelas e o registro.
- **Timeout e proxy**: varredura de fonte: em `autenticacao.ts`, o número de `fetch(` é igual ao de `AbortSignal.timeout(`; `main.ts` usa `lerTrustProxy`.
- **Telas**: `node --test apps/gestao/test/*.test.ts apps/atendimento/test/*.test.ts`. Varredura de fonte, como as suítes existentes: link e contador na lista; frases, colunas e chamadas da tela de pedidos; a tela não usa `sessionStorage`, `localStorage` nem `console`; botão da ficha só em `convite_pendente`; links em `/` e `/entrar`; `/esqueci-senha` manda JSON para `/senha/esqueci`.
- **Regressão**: `node --test services/api/test/*.test.ts` e typecheck com `tsc --noEmit` em `services/api`, `apps/gestao` e `apps/atendimento`, depois de `pnpm install` na raiz da worktree. O workspace não tem CI.

O QA percorre a Verificação pós-deploy como usuário.

## Technical Decisions

- **Senha só na aprovação, entregue em mãos.** Decidido por edi2117 em 13/12/2026. Descartados: mostrar a senha a quem pediu (tomada de conta) e e-mail (exige infraestrutura nova).
- **Este card entra depois do #104.** Medido: hoje `POST /v1/senha/redefinir` é o único caminho para o profissional trocar a senha temporária, inclusive no primeiro acesso (`novo/page.tsx:124` manda para lá). Fechar esse caminho antes de `PUT /atendimento/senha` existir deixaria todo profissional novo sem acesso, e o C3 não fecharia. Descartados: criar a rota aqui, que duplicaria o #104, e adiar o bloqueio, que deixaria a conferência contornável.
- **Bloquear no serviço de autenticação, só com `cidadao` liberado.** A rota é pública; esconder o link não protege. Descartada: lista dos papéis recusados, que deixaria aberto um papel novo ou digitado errado.
- **Admin e gestor decidem, cada gestor no próprio cliente.** `exigirGestaoLocal` com `escopoDoCliente`. Pedido de outro cliente é 404, e não 403, para não confirmar que existe. O filtro `u.perfil = 'profissional'` impede que um pedido alcance conta administrativa.
- **Pedido anônimo nunca muda a situação.** Descartado: reabrir pedido aprovado, porque quem sabe o e-mail faria a gestão trocar de novo a senha recém-criada.
- **Conferência obrigatória e auditada.** Não impede um administrador mal-intencionado; o risco é aceito porque o workspace não tem segundo humano, e cada troca fica com autor, data e conferência na auditoria. O campo volta vazio ao gerar outra senha, porque a nova entrega pede nova conferência.
- **Limite por origem no Postgres, com trava.** 5 em 15 minutos, por IPv4 ou IPv6 /64. O Redis já existe na API, mas `sessao/redis.ts` engole erros e não tem contador atômico: o limite sumiria em silêncio quando o Redis caísse. Descartado também: limite em memória, que some no restart. Não há limite por conta, porque repetir não troca a senha. O teto de 5 é aceito também para uma unidade inteira atrás de um IP: são cinco pessoas esquecendo a senha em 15 minutos, e quem passar disso espera.
- **Falha durante a aprovação é resultado incerto.** A autenticação pode ter trocado a senha antes do erro. O pedido não é dado como aprovado, a incerteza fica no pedido e na auditoria, e gerar de novo resolve. Limite aceito: o timeout não cancela a escrita na autenticação. Se uma chamada antiga gravar depois da segunda, a senha entregue não entra, e o reparo é gerar outra.
- **Transação aberta durante a chamada à autenticação.** Serializa aprovações simultâneas; o timeout limita a espera a 10 s. Quem está de fora não prende o pool nessa trava: o pedido anônimo desiste em 200 ms por trava. Isso também evita que a demora revele que a conta existe.
- **Quem lembrou a senha não tem botão de cancelar.** O pedido fica aberto até a gestão decidir. O card define só aprovar e marcar como suspeito, e uma situação nova seria escolha de produto. Fica como melhoria possível.
- **Pedido repetido depois da aprovação aparece no contador.** A situação não muda, mas o selo `Pediu de novo` avisa a gestão de quem perdeu a senha antes de usar.
- **Conclusão só no `GET /eu`.** Ver o motivo na seção do `/eu`. Descartado: concluir também em `PUT /atendimento/senha`, por ser um segundo ponto para o mesmo efeito.
- **Origem apagada 90 dias depois do último pedido.** É dado pessoal e serve só para julgar o pedido. A versão anterior contava da decisão e deixava para sempre a origem de pedido nunca decidido. A limpeza roda no pedido público, em lotes, porque não há agendador.
- **Mesma resposta e piso de 500 ms.** Inclui o 429 e os erros. O 400 e o 415 não dependem da conta.
- **Botão para convite pendente.** Até aqui, quem perdia a senha do convite usava a redefinição direta, que o C5 fecha. Sem o botão, este card trancaria essa pessoa. A rota do convite não pede conferência, como a criação do profissional também não pede; a tela lembra de conferir o documento. Descartado: abrir pedido também para `convite_pendente`, porque o card e a decisão de 13/12 tratam de profissional ativo.
- **Só JSON na rota pública.** Obriga o preflight de CORS e impede que outro site use o navegador do visitante.
- **Suspeito só fecha o pedido.** Bloquear a conta daria a qualquer pessoa um jeito de tirar um profissional da estação.
- **Fora do escopo:** bloqueio por tentativas de login, expiração da senha temporária (exige agendador), a tomada de conta de paciente por `POST /v1/senha/redefinir` em ambiente com `RECUPERACAO_DIRETA` ligada (anterior a este card; o app do paciente já usa a rota com desafio), a chave interna versionada e a porta 4020 publicada (condições da spec do #95), esqueci a senha de paciente e de contas da gestão, e a enumeração de e-mail em `POST /v1/senha/pergunta`, que é do paciente.

## Pareceres do painel

Rodadas 1 e 2: `spec-feature-c172cf923ad5-20261224T165349` e `spec-feature-c172cf923ad5-20261224T165638`, com `--sensivel sim` e executor `claude` (`claude-opus-5-6`) nos três papéis. As duas leram o mesmo texto, porque a edição entre elas falhou; a tabela junta os achados das duas. Um achado `alta`, de produto, aplicado. Nenhuma divergência entre papéis.

| Papel | Veredito | Achado (severidade) | Destino |
|---|---|---|---|
| produto | aprovar com ajustes | 1. "Coordenação" pode não ter acesso à gestão (média) | Aplicado: a mensagem manda procurar a gestão responsável pela unidade |
| | | 2. O C5 deixa sem saída quem perdeu a senha do convite (alta na rodada 2) | Aplicado: botão `Gerar senha temporária` na ficha, com rota e função que já existem |
| | | 3. Limite por origem atrás de proxy ou NAT (média) | Aplicado: condição de deploy fora da dev. O teto de 5 fica, com o motivo em Technical Decisions |
| | | 4. O valor só chega depois do #104 inteiro (média) | Aplicado em parte: a dependência é só da rota e da tela de primeira senha. Fatiar o #104 não cabe a este card |
| | | 5. "É avisada" é só um contador (baixa) | Aplicado: texto do C2 |
| | | 6. Redigitar a conferência ao gerar outra senha (baixa) | Não aplicado: nova entrega pede nova conferência |
| arquiteto | aprovar com ajustes | 1. A rota pública prende o pool durante uma aprovação (média) | Aplicado: `lock_timeout` de 200 ms, medido, e testes |
| | | 2. Timeout atinge criação e edição de login (média) | Não aplicado: timeout em todos os `fetch` é decisão fechada do card. Efeito e reparo declarados em Migrations |
| | | 3. Pedido repetido depois da aprovação não avisa (média) | Aplicado: `pediuDeNovo`, selo e contador |
| | | 4. Padrão 0 atrás de proxy (média) | Aplicado: condição de deploy e log na subida |
| | | 5. Lista de papéis recusados falha aberta (média) | Aplicado: só `cidadao` |
| | | 6. Editar a ficha durante a aprovação desfaz a senha (baixa) | Aplicado: `for update of ps, u` e teste |
| | | 7. Aprovação incerta não aparece no pedido e ainda deixa marcar suspeito (média) | Aplicado: `senha_incerta_em`, aviso na linha e 409 no suspeito |
| | | 8. O rollback manda rodar um arquivo que o revert apaga (baixa) | Aplicado: comando lendo o arquivo do merge |
| | | 9. Contador sobre lista cortada em 200 (baixa) | Aplicado: `aguardando` vem de `count(*)` |
| | | 10. Limpeza com a trava na mão, até para quem leva 429 (média) | Aplicado: a limpeza só roda depois de aceitar a tentativa |
| seguranca | sem bloqueante | 1. Gerar outra senha apaga a conferência anterior (média) | Aplicado: linha `conferencia_senha` na auditoria |
| | | 2. `API_TRUST_PROXY` errado bloqueia todos (média) | Aplicado: condição de deploy e `logger.warn` no 429 |
| | | 3. Lista de negação de papéis (média) | Aplicado: só `cidadao` |
| | | 4. Número de documento na conferência (baixa) | Aplicado: a API recusa sequência de 6 ou mais dígitos |
| | | 5. Conta de paciente segue tomável só com o login em `RECUPERACAO_DIRETA` (média) | Aplicado em parte: risco anterior ao card, registrado em Fora do escopo; checagem no pós-deploy; o texto da tela deixa de mandar o paciente para lá |

Rodada 3, sobre o texto corrigido: `spec-feature-73016f0e6b02-20261224T165856`, mesmos papéis e executor. Nenhum achado `alta`. O script acusou uma divergência só de severidade: ele agrupou dois achados diferentes sem linha no mesmo arquivo. Nenhum papel contestou outro.

| Papel | Achado (severidade) | Destino |
|---|---|---|
| produto | 1. Quem lembrou a senha deixa o pedido aberto (média) | Registrado como limitação em Technical Decisions |
| | 2. O C3 depende do #104 (média) | Já declarado em Execution; fatiar o #104 não cabe a este card |
| | 3. A tela de pedidos não aponta o botão do convite (baixa) | Aplicado: frase fixa |
| | 4. A trava de dígitos recusa data e telefone sem explicar (baixa) | Aplicado: mensagem |
| | 5. Origem como IP cru (baixa) | Aplicado: rótulo e aviso de redes diferentes |
| arquiteto | 1. Queda no meio da aprovação não deixa rastro (média) | Aplicado: marca de incerteza gravada antes da chamada |
| | 2. A rota do convite não tem trava nem `no-store` (média) | Aplicado |
| | 3. O timeout não cancela a escrita (baixa) | Registrado como limite aceito |
| | 4. Falha ao concluir derruba o login (baixa) | Aplicado: melhor esforço no `/eu` |
| seguranca | 1. A condição de deploy omite a chave interna (média) | Aplicado: condição, Fora do escopo e título do C5 |
| | 2. A senha do convite não pede conferência (média) | Aplicado em parte: aviso na tela e `no-store`; o contrato da rota não muda |
| | 3. O rollback reabre a tomada de conta (média) | Aplicado: o revert preserva a proteção |
| | 4. Uma rajada ocupa o pool (baixa) | Aplicado: `pg_try_advisory_xact_lock` |

Os ajustes da rodada 3 não passaram por nova rodada, porque nenhum veio de achado `alta`.

## Coding Standards

Molde de `profissionais.service.ts` e `gestao-senha.controller.ts`: funções de serviço com `deps`, `ErroHttp` com mensagem em pt-BR, `{ mensagem }` nos erros tratados, consultas com parâmetros, transação explícita com `begin`, `commit`, `rollback` e `release` no `finally`. Telas sem biblioteca nova. A senha nunca vai para `console`, log, auditoria, storage ou banco da API. Nada além do especificado.
