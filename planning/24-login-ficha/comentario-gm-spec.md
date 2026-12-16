<!-- gm:spec -->
# Login e gestão da própria ficha — Spec

## References

- Card: [#24](https://github.com/edi2117/health_promotion/issues/24) — repo `edi2117/health_promotion`
- PRD: não há

## Execution

- Repo: `edi2117/health_promotion` (working dir `healthcare/toda-saude-municipal-ia/` no workspace)
- Base branch: `main`
- Feature branch: uma por fase, não uma branch única. Fase 1 `feat/24-login`. Fase 2 `feat/24-editar-ficha`. Fase 3 `feat/24-inativar`.

## Requisitos & critérios de aceite

1. Dado um usuário `cidadao` com paciente `ativo` e usuário `ativo`, quando informa o e-mail e a senha certos no app do paciente, então a API grava a sessão no Redis, o navegador recebe só o identificador `todasaude_sessao`, e `GET /v1/eu/cadastro` devolve a ficha desse paciente e de nenhum outro.
2. Dado um e-mail desconhecido, ou uma senha errada de conta `ativo` com paciente `ativo` quando o tipo é `cidadao`, quando tenta entrar, então a resposta é 401 `{ "erro": "credenciais", "mensagem": "E-mail ou senha não conferem." }`, sem sessão no Redis e sem dizer qual dos dois falhou. Conta `bloqueado`, `convite_pendente` ou paciente `inativo` não cai neste critério: cai no 3, mesmo com senha errada.
3. Dado um paciente `inativo`, um usuário `bloqueado` ou um usuário `convite_pendente`, quando tenta entrar, então a resposta é 403 `{ "erro": "conta_inativa", "mensagem": "Esta conta está inativa." }` e não nasce sessão. A senha não é conferida.
4. Dado o cidadão autenticado, quando salva telefone, e-mail, logradouro, número, bairro, município, tipo sanguíneo e uma foto de até 2 MB jpeg, png ou webp, então a próxima abertura devolve esses valores e a foto abre por uma URL que expira em 300 segundos.
5. Dado o cidadão autenticado, quando envia nome, CPF, nascimento ou CNS, então a API responde 400 e esses campos não mudam.
6. Dado o cidadão autenticado, quando cancela a própria conta, então o paciente fica `inativo` com motivo `cancelado pela própria pessoa`, o usuário fica `bloqueado`, a conta de autenticação é desativada (a definir no serviço de autenticação), as sessões dele saem do Redis, a ficha continua consultável pelo papel `gestao`, e um novo login recebe `conta_inativa`.
7. Dado um usuário `administrador` com papel `gestao` na conta de autenticação e sem linha em `paciente`, quando entra pelo mesmo `POST /v1/sessao` e lista pacientes, então a resposta do login é `{ "papel": "gestao" }` e cada item traz só cadastro: id, nome, nascimento, cpf, telefone, email, logradouro, numero, bairro, municipio, tipoSanguineo, origem, situacao, unidadeId, motivoInativacao. Não traz alergia, prescrição, evolução nem nota.
8. Dado o papel `gestao` e um paciente `ativo`, quando inativa com motivo de 1 a 500 caracteres, então o paciente fica `inativo`, o usuário `bloqueado` quando houver `usuario_id`, a conta de autenticação desse usuário é desativada (a definir no serviço de autenticação) e as sessões saem do Redis. Sem `usuario_id`, só a ficha do paciente muda e o serviço de autenticação não é chamado. Motivo vazio ou só espaços responde 400 e não muda nada.
9. Dado o papel `gestao` e um paciente `inativo`, quando reativa, então o paciente volta a `ativo` e o motivo some. Se houver `usuario_id`, o usuário volta a `ativo` e a conta de autenticação é reativada (a definir no serviço de autenticação). Sem `usuario_id`, o serviço de autenticação não é chamado. Reativar quem já está `ativo`, ou inativar quem já está `inativo`, responde 409. Não nasce sessão para o paciente.
10. Dado `vigilancia`, `gestao_unidade`, `medicina`, `enfermagem`, `odontologia`, `apoio` ou `cidadao`, quando chama listar, inativar ou reativar, então a resposta é 403 e o paciente não muda.
11. A sessão no Redis da API expira junto com a sessão do serviço de autenticação, no instante `expiraEm` devolvido no login (8 horas). Não há refresh. Depois disso o cookie deixa de abrir a ficha e a pessoa entra de novo.

## Premissas medidas

- Branch `dev` não existe. `git branch -a` em 7 dez 2026 mostra só `main` e `origin/main`. A base é `main`.
- Não há tabelas de usuário nem de paciente. `psql \dt` no banco `todasaude` em 7 dez 2026 lista só `spatial_ref_sys`.
- Redis responde `PONG` em `todasaude-redis` em 7 dez 2026.
- O serviço de autenticação (`services/autenticacao`, `http://localhost:4020` no host, `http://autenticacao:4020` no compose) guarda as contas na tabela `autenticacao_conta` (`id`, `login`, `email`, `nome`, `senha_hash`, `papel`, `ativo`, `senha_temporaria`). `POST /v1/sessoes` com `{ "login", "senha" }` devolve 401 `{ "mensagem" }` para senha errada ou conta inativa. Com a conta do seed dev (`gestao` / `gestao`, e-mail `gestao@todasaude.local`, papel `gestao`) devolve 201 `{ "token", "contaId", "login", "email", "nome", "papel", "expiraEm" }`. O token é uma string opaca, guardada no Redis do serviço com validade de 8 horas; não é JWT e não há refresh. O campo `login` casa por login ou por e-mail, em minúsculas, então `gestao@todasaude.local` também entra. Cada conta tem um único papel.
- A gestão de contas do serviço (`POST /v1/contas`, `GET`, `PATCH` e `DELETE /v1/contas/:id`, `PUT /v1/contas/:id/senha`) exige o header `x-chave-interna`, igual à env `AUTENTICACAO_CHAVE` (em dev, `todasaude-dev`). O serviço não tem endpoint para desativar uma conta (`ativo=false`) nem para encerrar as sessões de uma conta; elas só saem ao trocar a senha ou apagar a conta. A API usa o adaptador `portasDaAutenticacao()` em `services/api/src/auth/autenticacao.ts`, com `AUTENTICACAO_URL` (default `http://autenticacao:4020`) e `AUTENTICACAO_CHAVE`.
- MinIO em 7 dez 2026 tem os buckets `fotos`, `anexos` e `planos-de-parto`.
- Não há tela de login. `apps/paciente/app/page.tsx` linhas 6–8 são o título, um parágrafo e `<Status />`. O atendimento, `apps/atendimento/app/page.tsx` linhas 6–8, idem, e `apps/atendimento/app/status.tsx` linha 16 chama a API na porta 3012 (`apps/atendimento/package.json` linha 6). A API só tem `GET /health` em `services/api/src/health.controller.ts` linha 30. O CORS em `services/api/src/main.ts` linhas 7–12 lista 3011, 3012 e 3013 e não envia credencial.

## Technical Overview

Três fases, uma spec. A fase 1 faz o login. A fase 2 faz a pessoa editar a própria ficha. A fase 3 faz o cancelamento no app e a inativação e a reativação na gestão.

A senha é digitada no app e vai à API. A API pede o token ao serviço de autenticação com `POST {AUTENTICACAO_URL}/v1/sessoes`. O token opaco devolvido fica no Redis da API. O navegador guarda o cookie `todasaude_sessao` com um UUID. A API lê o cookie, busca a sessão e recusa se não houver.

Quem cancela a própria conta é o cidadão, no app. Quem inativa ou reativa os outros pacientes é só o papel `gestao`, na gestão, vendo só o cadastro. O atendimento não ganha rota de inativar neste card.

## Implementation Details

### Sessão

`POST /v1/sessao` body `{ "email": string, "senha": string }`.

Normalizar o e-mail com trim e minúsculas. Buscar `usuario` por e-mail. Se não houver, responder 401 `credenciais` sem chamar o serviço de autenticação. Se `usuario.situacao` não for `ativo` (`bloqueado` ou `convite_pendente`), responder 403 `conta_inativa` sem chamar o serviço de autenticação, mesmo com senha errada. Se `tipo` for `cidadao` e não houver linha em `paciente`, responder 403 `{ "erro": "sem_ficha" }` sem chamar o serviço de autenticação. Se `tipo` for `cidadao` e o paciente não estiver `ativo`, responder 403 `conta_inativa` sem chamar o serviço de autenticação. `profissional` e `administrador` não precisam de linha em `paciente`; `pacienteId` da sessão fica `null`.

Se a conta passou nessas checagens, `POST {AUTENTICACAO_URL}/v1/sessoes` com `{ "login": <e-mail>, "senha": <senha> }`. `AUTENTICACAO_URL` default `http://autenticacao:4020`. Resposta 401 (senha que não confere, inclusive usuário `ativo` no banco da API e conta de autenticação inativa): 401 `credenciais`. Serviço de autenticação inacessível, falha ou HTTP 5xx: 503 `{ "erro": "autenticacao" }`, sem cookie. Não gravar senha em log, auditoria nem Redis.

O papel é o campo `papel` da resposta do login (a conta tem um único papel). Ele tem de estar nesta lista: `cidadao`, `medicina`, `enfermagem`, `odontologia`, `apoio`, `gestao`, `vigilancia`, `gestao_unidade`. Papel fora da lista: 503 `{ "erro": "papel" }`, sem sessão. O papel tem de casar com `usuario.tipo`: `cidadao` com `cidadao`; `gestao` com `administrador`; os outros seis com `profissional`. Se não casar, 403 `{ "erro": "papel_divergente" }`, sem sessão.

Sucesso: criar UUID. Gravar no Redis a chave `sessao:{uuid}` com TTL = segundos até o `expiraEm` da resposta do login. Valor JSON: `usuarioId`, `pacienteId`, `papel`, `accessToken` (o token opaco do serviço de autenticação). Falha ao gravar: 503 `{ "erro": "redis" }`, sem cookie. Acrescentar o UUID ao conjunto `usuario:{usuarioId}:sessoes` com o mesmo TTL renovado a cada login. `Set-Cookie: todasaude_sessao={uuid}; HttpOnly; SameSite=Lax; Path=/; Max-Age={segundos até expiraEm}`. Resposta 200 `{ "papel": "<papel>" }`. O corpo não contém `accessToken` nem o token opaco, e a resposta não traz header `Authorization`.

`DELETE /v1/sessao` apaga a chave, tira o UUID do conjunto e envia `Set-Cookie` com `Max-Age=0`. Sem cookie, responde 204. É a única rota `/v1`, junto com `POST /v1/sessao`, que responde sem sessão.

Toda outra rota `/v1` exige o cookie. Sem sessão: 401 `{ "erro": "sem_sessao" }`.

CORS com `credentials: true` e as três origens que já estão em `main.ts`: `http://localhost:3011`, `http://localhost:3012`, `http://localhost:3013`. O app do paciente e o da gestão chamam a API com `credentials: "include"`. O atendimento permanece na lista para o `Status` que já chama a API.

### Ficha da própria pessoa

`GET /v1/eu/cadastro` só para `papel=cidadao` e paciente `ativo`. Outro papel: 403 `sem_permissao`. Paciente inativo: 403 `conta_inativa`. Corpo:

```json
{
  "id": "uuid",
  "nome": "string",
  "nascimento": "YYYY-MM-DD",
  "cpf": "string",
  "telefone": "string",
  "email": "string",
  "logradouro": "string",
  "numero": "string",
  "bairro": "string",
  "municipio": "string",
  "cns": "string ou null",
  "tipoSanguineo": "string ou null",
  "fotoUrl": "string ou null",
  "origem": "autocadastro ou equipe",
  "situacao": "ativo"
}
```

`fotoUrl` é URL pré-assinada do MinIO por 300 segundos, ou null.

`PATCH /v1/eu/cadastro` e `POST /v1/eu/cadastro/foto` usam a mesma guarda do GET: `papel=cidadao` e paciente `ativo`. Outro papel ou paciente inativo: 403 `conta_inativa` no paciente inativo e 403 `sem_permissao` no papel errado. Nada é gravado.

`PATCH` aceita só `telefone`, `email`, `logradouro`, `numero`, `bairro`, `municipio`, `tipoSanguineo`. Presença de `nome`, `cpf`, `nascimento` ou `cns` responde 400 `{ "erro": "campo_proibido" }` e não grava nada. Campo ausente não muda. Campo presente com string vazia ou só espaços responde 400 `{ "erro": "campo_vazio" }` e não grava nada. `tipoSanguineo` null limpa o campo. Valores: `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`. E-mail novo passa pelo mesmo trim e minúsculas. É único em `usuario.email` e em `paciente.email`. Conflito: 409 `{ "erro": "email_em_uso", "mensagem": "Esse e-mail já está em uso." }` sem abrir a outra ficha. A transação grava `usuario.email` e `paciente.email` e a auditoria, e fica aberta. Em seguida `PATCH {AUTENTICACAO_URL}/v1/contas/{conta_id}` com o header `x-chave-interna` = `AUTENTICACAO_CHAVE` (em dev, `todasaude-dev`). Corpo do PATCH: `{ "email": "<novo>", "login": "<novo>" }`. Se o PATCH falhar, `ROLLBACK` e 503 `{ "erro": "autenticacao" }`. Se passar, `COMMIT`. CPF não entra nesse patch.

`POST /v1/eu/cadastro/foto` multipart, campo `foto`. Acima de 2000000 bytes ou tipo fora de `image/jpeg`, `image/png`, `image/webp`: 400 `{ "erro": "foto_invalida" }` e o objeto anterior permanece. A API sobe o objeto novo primeiro, chave `fotos/{pacienteId}/{uuid}.{ext}` no bucket `fotos`. Falha no upload: 503 `{ "erro": "minio" }` e `foto_chave` não muda. Depois grava `foto_chave` e a auditoria. Só então apaga o objeto anterior; se a exclusão falhar, a ficha já aponta para a nova chave e o erro fica no log, sem reverter a ficha. A resposta é o mesmo corpo do GET.

### Cancelar a própria conta

`POST /v1/eu/conta/cancelar` sem corpo. Só o cidadão da sessão, paciente `ativo`. Outro papel: 403 `sem_permissao`. A transação grava `paciente.situacao=inativo`, `motivo_inativacao=cancelado pela própria pessoa`, `inativado_em=now()`, `inativado_por=usuarioId`, `usuario.situacao=bloqueado` e a linha de auditoria `acao=cancelar`, e fica aberta. Com a transação aberta, a API pede ao serviço de autenticação que desative a conta `{conta_id}` (a definir no serviço de autenticação: hoje não há endpoint para `ativo=false`). Se a chamada falhar, `ROLLBACK` e 503 `{ "erro": "autenticacao" }`: paciente continua `ativo`. Se passar, `COMMIT`, apaga cada sessão listada em `usuario:{usuarioId}:sessoes` e o conjunto. Falha ao apagar o Redis não desfaz o banco: as chaves expiram em no máximo 8 horas (o TTL da sessão) e a resposta continua 204. Cookie `Max-Age=0`. Se a ficha já está inativa e ainda há sessão, responde 403 `conta_inativa`.

### Gestão

Telas em `apps/gestao`, porta 3013. Só `papel=gestao`.

`GET /v1/gestao/pacientes?q=` . `q` opcional. Ausente ou string vazia: os primeiros 20 por nome. Depois do trim, mais de 80 caracteres: 400 `{ "erro": "q" }` e nenhuma linha. A busca é `ILIKE` em nome ou CPF, com `%`, `_` e `\` do texto escapados, então esses caracteres são literais. Limite 20, sem página seguinte. Item sem `fotoUrl` e sem dado clínico, no formato do critério 7. A tela da gestão diz que a lista é os primeiros 20.

`POST /v1/gestao/pacientes/:id/inativar` body `{ "motivo": string }`. Motivo com trim entre 1 e 500 caracteres. Fora disso, 400 `{ "erro": "motivo" }` e nada muda. Paciente já `inativo`: 409 `{ "erro": "ja_inativo" }`. Com `usuario_id`, o efeito no paciente, no usuário, na conta de autenticação e nas sessões é o do cancelamento, com o motivo informado, `acao=inativar` e `inativado_por` = usuário `gestao` da sessão. Paciente sem `usuario_id` só muda a ficha do paciente e a auditoria, na mesma transação, e não chama o serviço de autenticação.

`POST /v1/gestao/pacientes/:id/reativar` sem corpo. Paciente `ativo`: 409 `{ "erro": "ja_ativo" }`. Transação: `situacao=ativo`, `motivo_inativacao=null`, `inativado_em=null`, `inativado_por=null`, auditoria `acao=reativar`. Se houver `usuario_id`, também `usuario.situacao=ativo` e, com a transação ainda aberta, a API pede ao serviço de autenticação que reative a conta `{conta_id}` (a definir no serviço de autenticação: hoje não há endpoint para `ativo=true`). Falha dessa chamada faz `ROLLBACK` e 503 `{ "erro": "autenticacao" }`. Sem `usuario_id`, `COMMIT` sem chamar o serviço de autenticação. Não cria sessão.

Papel diferente de `gestao`: 403 `{ "erro": "sem_permissao" }` sem alterar dado. Id inexistente: 404.

Não existe rota de inativar nem de reativar em `apps/atendimento`.

### Auditoria

Tabela `auditoria`. Cada edição de campo, cancelamento, inativação e reativação grava `autor_id`, `quando`, `ficha`, `ficha_id`, `acao`, `campo`. `acao` é `editar`, `cancelar`, `inativar` ou `reativar`. Senha não entra. Log de aplicação não imprime CPF completo: só os três primeiros e os dois últimos.

## File Change Summary

- `services/api/migrations/001_cadastro_acesso.sql` — cria `usuario`, `paciente`, `auditoria`, `schema_migracao`.
- `services/api/src/db/migrar.ts` — aplica migrations pendentes na subida.
- `services/api/src/main.ts` — chama o migrador e liga credencial no CORS.
- `services/api/src/sessao/` — pedido de token ao serviço de autenticação, Redis, cookie, guarda.
- `services/api/src/auth/autenticacao.ts` — adaptador `portasDaAutenticacao()` (porta `PortasAutenticacao`) para o serviço de autenticação.
- `services/api/src/cadastro/eu.controller.ts` — GET, PATCH, foto, cancelar.
- `services/api/src/cadastro/gestao.controller.ts` — listar, inativar, reativar.
- `services/api/src/cadastro/minio.ts` — URL pré-assinada e upload no bucket `fotos`.
- `packages/contracts/src/cadastro.ts` — Zod dos corpos acima.
- `packages/api-client/src/sessao.ts` — fetch com `credentials: "include"`.
- `apps/paciente/app/login/page.tsx` — e-mail e senha. Se o papel da resposta não for `cidadao`, mostra "Esta entrada não é do app do paciente." e chama `DELETE /v1/sessao`.
- `apps/paciente/app/cadastro/page.tsx` — leitura e edição da própria ficha, foto e cancelar.
- `apps/gestao/app/login/page.tsx` — o mesmo formulário. Se o papel não for `gestao`, mostra "Esta entrada não abre o cadastro." e chama `DELETE /v1/sessao`.
- `apps/gestao/app/cadastros/pacientes/page.tsx` — lista, motivo, inativar e reativar.
- `services/api/src/cadastro/cadastro.spec.ts` — casos do plano de testes.
- `apps/atendimento` — sem arquivo novo.

## Migrations & compatibilidade

`001_cadastro_acesso.sql` cria as tabelas se não existirem. Não apaga dado. Não há tabela prévia de paciente. `unidade_id` é uuid nulo sem chave estrangeira, porque a tabela de unidade não existe. `migrar.ts` só insere a linha em `schema_migracao` depois de conferir que `usuario`, `paciente` e `auditoria` existem com as colunas desta seção. Se a tabela já existir com outra forma, a subida da API falha com erro e a linha não é inserida. A #7, se criar as mesmas tabelas, deve usar estes nomes e tipos.

`usuario`: `id uuid pk`, `conta_id text not null unique` (constraint `usuario_conta_id_key`; a `001` cria a coluna com o nome anterior e `services/api/db/005_conta_autenticacao.sql` a renomeia para `conta_id`, o id da conta no serviço de autenticação), `email text not null unique`, `nome text not null`, `tipo text not null` em `cidadao|profissional|administrador`, `situacao text not null` em `convite_pendente|ativo|bloqueado`.

`paciente`: `id uuid pk`, `usuario_id uuid unique references usuario(id)`, `nome text not null`, `nascimento date not null`, `cpf text not null unique`, `telefone text not null`, `email text not null unique`, `logradouro text not null`, `numero text not null`, `bairro text not null`, `municipio text not null`, `cns text unique`, `tipo_sanguineo text`, `foto_chave text`, `origem text not null` em `autocadastro|equipe`, `situacao text not null` em `ativo|inativo`, `unidade_id uuid`, `motivo_inativacao text`, `inativado_em timestamptz`, `inativado_por uuid references usuario(id)`.

`auditoria`: `id uuid pk`, `quando timestamptz not null`, `autor_id uuid`, `ficha text not null`, `ficha_id uuid not null`, `acao text not null`, `campo text`.

## Rollback

A migration de volta apaga `auditoria`, `paciente`, `usuario` e a linha `001_cadastro_acesso.sql` em `schema_migracao`, nesta ordem, só se nenhuma migration posterior tiver rodado. Sessões no Redis expiram em no máximo 8 horas. Esta feature não cria conta no serviço de autenticação: o rollback não ativa nem desativa ninguém lá. Objetos já gravados no bucket `fotos` não são apagados; a chave leva um UUID e deixa de ser referenciada quando a tabela some.

## Verificação pós-deploy

N/A — não há produção nem regra de faturamento. A prova é o plano de testes contra a API local.

## Plano de testes

`services/api/src/cadastro/cadastro.spec.ts`, runner `node --test`, com Postgres, Redis, serviço de autenticação e MinIO do compose compartilhado. O setup cria o cidadão com `POST /v1/contas` no serviço de autenticação (`127.0.0.1:4020`, header `x-chave-interna` = `todasaude-dev`, papel `cidadao`) e insere `usuario` e `paciente`. Não usa `/cadastrar`.

- `entra e vê só a própria ficha` — critério 1. Dois pacientes. A sessão de um não devolve o outro. O corpo do login é `{ "papel": "cidadao" }` e não contém token.
- `senha errada e e-mail desconhecido` — critério 2. Os dois corpos são iguais. `EXISTS` da chave `sessao:*` não aumenta. Conta ativa com senha errada é 401; não é 403.
- `conta inativa não entra` — critério 3. Três casos separados, todos sem chave nova no Redis e sem chamada de login ao serviço de autenticação (contada por um proxy): paciente `inativo`, usuário `bloqueado`, usuário `convite_pendente`. Os três corpos são o 403 `conta_inativa`, inclusive com senha errada.
- `salva contato, endereço, tipo e foto` — critério 4. Reabre e compara telefone, e-mail, endereço e tipo. A `fotoUrl` é HTTP 200 e o query `X-Amz-Expires` é 300. Jpeg, png e webp passam. Gif e arquivo acima de 2 MB respondem 400 e a `foto_chave` anterior permanece. Upload com MinIO fechado (`S3_ENDPOINT` apontando para `http://127.0.0.1:9`) responde 503 `minio` e não muda `foto_chave`. E-mail repetido responde 409 e a conta de autenticação do primeiro usuário continua com o e-mail antigo (`GET /v1/contas/:id`).
- `recusa nome, cpf, nascimento e cns` — critério 5. A resposta é 400 `campo_proibido` e um `SELECT` mostra os quatro valores iguais aos de antes.
- `cancela a própria conta` — critério 6. Depois do 204: paciente `inativo` com motivo `cancelado pela própria pessoa`, usuário `bloqueado`, `GET /v1/contas/:id` mostra `ativo=false` (a definir no serviço de autenticação), o conjunto `usuario:{id}:sessoes` não existe, `GET /v1/gestao/pacientes` ainda devolve a linha, e o login seguinte é 403 `conta_inativa`.
- `gestão lista só o cadastro` — critério 7. Login de `administrador` sem paciente devolve `{ "papel": "gestao" }`. Cada item tem exatamente as chaves do critério 7. Não há `alergia`, `prescricao`, `evolucao`, `nota` nem `fotoUrl`.
- `gestão inativa com motivo e reativa` — critérios 8 e 9. Motivo `""` e motivo `"   "` respondem 400 e o `SELECT` não muda. Motivo de 500 caracteres bloqueia o usuário, desativa a conta de autenticação (a definir no serviço de autenticação) e apaga as sessões. Inativar de novo é 409 `ja_inativo`. Reativar reativa a conta de autenticação (a definir no serviço de autenticação), limpa motivo, `inativado_em` e `inativado_por`, e não cria `sessao:*` para o paciente. Reativar de novo é 409 `ja_ativo`.
- `outro papel não inativa` — critério 10. O setup cria um usuário de cada papel listado. Para cada um, listar, inativar e reativar respondem 403 `sem_permissao` e o paciente alvo continua `ativo`.
- `cidadão sem ficha e paciente sem usuário` — 403 `sem_ficha` no login de `cidadao` sem paciente, sem login no serviço de autenticação. Inativar e reativar paciente sem `usuario_id` mudam só `paciente` e a auditoria, e o contador de chamadas de gestão de contas (`/v1/contas`) no proxy fica em zero.
- `autenticação fora derruba a transação` — cancelar, inativar, reativar e trocar e-mail com `AUTENTICACAO_URL` em `http://127.0.0.1:9` respondem 503 `autenticacao` e o `SELECT` volta ao estado anterior. A linha de auditoria também não fica.
- `sessão expira` — critério 11. TTL da chave Redis igual aos segundos até o `expiraEm` do login (8 horas). Cookie `Max-Age` igual. Corpo e headers do login sem `accessToken`, sem o token opaco e sem `Authorization`. Com TTL forçado a 1 segundo, o GET seguinte é 401 `sem_sessao`.
- `mascara de cpf` — a função que prepara o log, chamada com um CPF de 11 dígitos, devolve só os três primeiros e os dois últimos.

## Technical Decisions

- Spec completa, porque login, ficha e inativação mudam regra nas duas portas.
- Formulário no app. A senha passa pela API até o serviço de autenticação. Uma página de login externa foi descartada.
- A sessão fica no Redis. O token na página foi descartado. O cookie leva só o UUID. O papel da sessão é o `papel` devolvido pelo serviço de autenticação no login, não a coluna `usuario.tipo`. A coluna só precisa casar com esse papel.
- Conta que não está `ativo` responde 403 antes da senha, para a pessoa que cancelou reconhecer o estado. E-mail desconhecido e senha errada de conta ativa continuam no mesmo 401.
- A duração é a da sessão do serviço de autenticação, 8 horas (`expiraEm`), sem refresh.
- Quem devolve o acesso é o papel `gestao`, na gestão. Não nasce papel novo. `vigilancia` e `gestao_unidade` continuam sem tela de cadastro.
- O paciente inativa a própria conta no app. A inativação dos outros pacientes é na gestão, não no atendimento. O critério antigo que punha a inativação no atendimento foi substituído por esta decisão.
- A gestão vê só o cadastro. O prontuário foi descartado.
- Inativar profissional continua na #14 e não entra aqui.
- Cadastro público (#21), criar (#18), buscar e editar no atendimento (#19) e convite (#20) continuam fora.

## Coding Standards

NestJS e TypeScript na API. Next.js App Router nas telas. Zod em `packages/contracts` para os corpos desta spec. Nada de fila, conduta, campanha, FHIR nem WebSocket. Sem biblioteca nova de autenticação: `fetch` ao serviço de autenticação e `ioredis` ou o cliente `redis` oficial. A senha não entra em log. O implementador não acrescenta campo, rota nem papel que esta spec não nomeia.
