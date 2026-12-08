# Criar profissional com CBO — Spec

## References

- Card: [#12](https://github.com/edi2117/health_promotion/issues/12) — repo `edi2117/health_promotion`
- Cadastros: `../../../documentos/ESPECIFICACAO-CADASTROS.md` seções 2, 4 e 7
- Delta já escrito: `openspec/changes/app-gestao/specs/profissionais/spec.md`
- Catálogo: `cadastros/cbo-cabergs-tiss-2021.csv`

## Execution

- Repo: `edi2117/health_promotion` (working dir `toda-saude-municipal-ia/`)
- Base branch: `main`. O repositório não tem `dev` (`git branch -a` em 7 dez 2026: só `main` e `origin/main`).
- Feature branch: `feat/12-criar-profissional-cbo`

## Requisitos & critérios de aceite

1. Na gestão, um token com o papel de realm `gestao` cria, abre e edita o profissional. O corpo leva nome, e-mail, CBO, número do conselho, UF do conselho, unidade, equipe e microárea. O e-mail é o dado de login. A resposta da criação traz `situacao: "convite_pendente"` e `senhaTemporaria`. Um GET seguinte da mesma ficha não traz `senhaTemporaria`.
2. A pessoa entra em `http://localhost:3012/entrar` com essa senha. O Keycloak exige a troca antes de emitir o token. A primeira sessão chama `GET /eu` e a situação do usuário passa a `ativo`. Enquanto está `convite_pendente`, `POST /profissionais/:id/senha-temporaria` devolve outra senha, uma vez, e a anterior deixa de valer. Com `ativo`, essa rota responde 409 `A senha já foi definida.`
3. Token com papel `medicina`, `enfermagem`, `odontologia`, `apoio`, `vigilancia` ou `gestao_unidade`, e pedido sem token, não cria, não abre, não edita e não gera senha. A API responde 403 `Sem permissão para cadastrar profissional.` ou 401 `Sessão inválida.` O app de atendimento não tem formulário de profissional.
4. CBO `225130` grava papel `medicina` e conselho `CRM`. Código ausente do CSV, texto livre ou código do CSV sem derivação responde 400 `CBO fora do catálogo.` O cliente não envia papel nem conselho.
5. E-mail repetido, comparado em minúsculas, responde 409 `E-mail já cadastrado como <tipo>.`, em que `<tipo>` é `profissional`, `administrador` ou `cidadao`, sem devolver a outra ficha. A tripla conselho + UF + número, com o número aparado, responde 409 `Número de conselho já cadastrado.` O mesmo vale para o PATCH.

## Premissas medidas

- O banco `todasaude` no container `todasaude-postgres`, em 7 dez 2026, só tem a tabela `spatial_ref_sys` e as extensões `plpgsql` e `postgis` (`docker exec todasaude-postgres psql -U todasaude -d todasaude -c '\dt'`). Não há tabela de profissional, usuário ou CBO.
- A extensão PostGIS do banco `todasaude` é criada por `projetos/arq/init-multiple-dbs.sh`. O compose próprio `dev/compartilhado` saiu.
- `services/api/src/app.module.ts:1-7` registra só `HealthController`. `services/api/package.json` não depende de `pg` nem de um ORM.
- `apps/gestao/app/page.tsx:5-8` mostra o título Gestão, o parágrafo do painel e `<Status />`. `apps/atendimento/app/page.tsx:5-8` mostra o título Atendimento, o parágrafo da estação e `<Status />`. Nenhuma das duas tem formulário de profissional.
- O CSV tem 83 códigos únicos e o cabeçalho `codigo,descricao`. A linha 33 é `225130,MÉDICO DE FAMÍLIA E COMUNIDADE`. Os 83 códigos caem na tabela de derivação da seção 4.2 (56 medicina, 19 odontologia, 5 apoio, 3 enfermagem, 0 sem papel). Conferido por script nesta sessão.
- `dev/keycloak/realm/todasaude-realm.json:19-31` tem um usuário, `gestao`, com e-mail `gestao@todasaude.local` e papel `gestao`. O compose `dev/keycloak/docker-compose.yml` não declara SMTP. O cliente `todasaude-web` já aceita `http://localhost:3012/*` e `http://localhost:3013/*`. O arquivo de realm não declara protocol mapper.
- `git branch -a` nesta sessão: só `main`.

## Emenda 2026-12-07

O banco `todasaude` já tem `usuario`, `auditoria`, `paciente` e `schema_migracao` (versão `001_cadastro_acesso.sql`, card #24). A migração da #12 não recria `usuario` nem `auditoria`. Ela cria só `cbo` e `profissional`. Acrescenta `usuario.criado_em timestamptz not null default now()` se a coluna não existir. Acrescenta `auditoria.valor_anterior` e `auditoria.valor_novo` (text, nullable) se não existirem. Grava a versão em `schema_migracao(nome)`, não numa tabela `schema_migrations` nova. Nas escritas, `quando` vale no lugar de `em` e `autor_id` no lugar de `ator_usuario_id`. `acao` já é obrigatória na tabela existente: `criar` na criação da ficha e `editar` na alteração de campo, na senha temporária e na passagem para `ativo`. A tabela vazia `schema_migrations` é removida por esta migração. As tasks seguintes usam esses nomes.

## Emenda 2026-12-08

O Keycloak 26 não grava e-mail, username e papel de realm no mesmo pedido. O PATCH faz um PUT do usuário com e-mail e username e, só se o papel mudou, troca o papel de realm em seguida. Se o PUT rejeitar apenas a troca de username, um segundo PUT grava o e-mail novo e mantém o username anterior. Se a troca de papel falhar, a API restaura e-mail e username no Keycloak, desfaz a transação do banco e responde 502 `Não foi possível atualizar o login.`

## Technical Overview

A gestão, na rota `/cadastros/profissionais`, é a única tela que grava profissional. A API persiste a ficha e o usuário no PostgreSQL, semeia o CBO a partir do CSV e cria o usuário no Keycloak com senha temporária e ação `UPDATE_PASSWORD`. Papel clínico e conselho são calculados na API. Unidade, equipe e microárea são texto obrigatório, sem tabela de território. Inativar não entra.

## Implementation Details

### Dados

Arquivo novo `services/api/db/001_profissional.sql`, aplicado no bootstrap por `services/api/src/db/migrate.ts` antes de `app.listen`. A versão entra em `schema_migracao(nome)`, a tabela que a ficha de acesso já usa. Rodar duas vezes não reexecuta a versão. `usuario` e `auditoria` não são recriadas. A migração só acrescenta as colunas que faltam.

```sql
create table cbo (
  codigo text primary key,
  descricao text not null
);
alter table usuario
  add column if not exists criado_em timestamptz not null default now();
create table profissional (
  id uuid primary key,
  usuario_id uuid not null unique references usuario (id),
  cbo text not null references cbo (codigo),
  papel text not null check (papel in ('medicina', 'enfermagem', 'odontologia', 'apoio')),
  conselho text not null check (conselho in ('CRM', 'COREN', 'CRO', 'CREFITO', 'CRFa', 'CRP', 'CRN')),
  numero_conselho text not null,
  uf_conselho text not null,
  unidade text not null,
  equipe text not null,
  microarea text not null,
  unique (conselho, uf_conselho, numero_conselho)
);
alter table auditoria add column if not exists valor_anterior text;
alter table auditoria add column if not exists valor_novo text;
```

O seed insere as 83 linhas do CSV, na ordem do arquivo, com `codigo` e `descricao` aparados. O caminho é o primeiro que existir entre `<cwd>/cadastros/cbo-cabergs-tiss-2021.csv` e `<cwd>/../../cadastros/cbo-cabergs-tiss-2021.csv`. No compose, `working_dir` é `/repo`, então vale o primeiro. Falha de leitura aborta a transação: `schema_migracao` não ganha a versão e o bootstrap não escuta. Se existir a tabela vazia `schema_migrations`, esta migração a remove na mesma transação.

Não há coluna de senha. A auditoria pode registrar o campo `senha_temporaria`, sempre com os dois valores nulos. O segredo não entra.

### Derivação

Função pura `derivarCbo(codigo: string): { papel: "medicina" | "enfermagem" | "odontologia" | "apoio"; conselho: "CRM" | "COREN" | "CRO" | "CREFITO" | "CRFa" | "CRP" | "CRN" } | null` em `services/api/src/profissionais/cbo.ts`.

Primeiro o mapa exato: `223505` e `322205` e `322230` → enfermagem, COREN; `223605` e `223905` → apoio, CREFITO; `223810` → apoio, CRFa; `251510` → apoio, CRP; `223710` → apoio, CRN. Depois o prefixo de quatro dígitos: `2251`, `2252`, `2253` → medicina, CRM; `2232` → odontologia, CRO. Qualquer outro retorno, inclusive código presente no CSV, é `null` e a API responde 400 `CBO fora do catálogo.`

### Contrato

Em `packages/contracts/src/profissional.ts`, Zod:

- `nome`: texto aparado, 1 a 200
- `email`: texto aparado, e-mail, até 200; a API grava em minúsculas
- `cbo`: seis dígitos; qualquer outro formato responde 400 `CBO fora do catálogo.`
- `numeroConselho`: texto aparado, 1 a 20
- `ufConselho`: uma de AC, AL, AM, AP, BA, CE, DF, ES, GO, MA, MG, MS, MT, PA, PB, PE, PI, PR, RJ, RN, RO, RR, RS, SC, SE, SP, TO
- `unidade`, `equipe`, `microarea`: texto aparado, 1 a 120 cada

O objeto não tem papel, conselho, situação nem senha. Campo vazio: 400 `Preencha <rótulo>.` E-mail inválido: `E-mail inválido.` UF fora da lista: `UF do conselho inválida.`

`packages/contracts/src/index.ts` reexporta esse módulo e mantém `servicosCompartilhados`.

### API

Dependência nova: `pg`. Pool com `DATABASE_URL`. Sem ORM.

Guard em `services/api/src/auth/guard.ts`. O token é o Bearer. A assinatura é conferida pelo JWKS de `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/certs`. Papéis lidos de `realm_access.roles`. Sem Bearer ou assinatura inválida: 401 `Sessão inválida.` Papel diferente de `gestao` nas rotas abaixo, exceto `GET /eu`: 403 `Sem permissão para cadastrar profissional.`

O guard, nas rotas de profissional, só olha o papel depois de resolver a identidade. Se `realm_access.roles` não vier no token, a API lê os papéis de realm desse `sub` na admin API. No primeiro token com papel `gestao` cujo `sub` ainda não está em `usuario`, a API insere `tipo = administrador` e `situacao = ativo` antes de qualquer 401 por `sub` desconhecido. O e-mail sai da claim `email` ou, se vier vazia, da admin API. O nome sai da claim `name` ou, se vier vazia, de `firstName` + `lastName` na admin API, aparados; se ainda assim ficar vazio, usa `preferred_username`. Sem e-mail depois disso, 401 `Sessão inválida.` Essa inserção não roda para os outros papéis. O realm importado não muda.

Rotas, todas JSON:

- `GET /cbos` — papel `gestao`. Lista `{ codigo, descricao }` dos 83, ordem do código.
- `GET /cbos/:codigo` — papel `gestao`. `{ codigo, descricao, papel, conselho }` ou 400 `CBO fora do catálogo.`
- `POST /profissionais` — papel `gestao`. Primeiro cria o usuário no Keycloak e só então grava o banco, com `usuario.keycloak_id` igual ao id devolvido. O usuário nasce habilitado, `username` e `email` iguais ao e-mail em minúsculas, `emailVerified = true`, papel de realm igual ao papel derivado, senha de 16 caracteres com `temporary = true`, ação requerida `UPDATE_PASSWORD`. A senha sai de `crypto.randomInt` sobre o alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789`. `usuario.tipo = profissional` e `situacao = convite_pendente`. Resposta 201 com a ficha e `senhaTemporaria`. A senha não é gravada no Postgres. Se o Keycloak falha, não há linha nova. Se o banco falha depois do Keycloak, a API apaga esse usuário no Keycloak e responde 502 `Não foi possível criar o login.` A auditoria da criação só é gravada depois que o banco e o Keycloak concluíram.
- `GET /profissionais` — papel `gestao`. Todas as fichas, ordem de `nome`, sem senha.
- `GET /profissionais/:id` — papel `gestao`. 404 `Profissional não encontrado.` Sem senha.
- `PATCH /profissionais/:id` — papel `gestao`. O mesmo corpo do POST. Recalcula papel e conselho se o CBO mudou. O e-mail é o login (`loginWithEmailAllowed` já é true no realm). O PUT do usuário leva o e-mail novo e o username igual a esse e-mail. Se o PUT rejeitar só a troca de username, um segundo PUT grava o e-mail novo e mantém o username que o Keycloak já tinha. Se o papel derivado mudou, a troca do papel de realm vem em seguida; se ela falhar, a API restaura e-mail e username, desfaz a transação do banco e responde 502 `Não foi possível atualizar o login.` Não muda `situacao` e não devolve senha. E-mail ou conselho repetido no PATCH usa os mesmos 409 do POST. Papel clínico leva 403.
- `POST /profissionais/:id/senha-temporaria` — papel `gestao`. Só com `situacao = convite_pendente`. Substitui a senha no Keycloak, `temporary = true`, e devolve `{ senhaTemporaria }`. Com `ativo` ou `bloqueado`: 409 `A senha já foi definida.`
- `GET /eu` — qualquer token válido. Para papel `gestao`, a inserção descrita acima acontece antes da busca. Para os demais, `sub` ausente em `usuario` responde 401 `Sessão inválida.` Se `situacao` é `convite_pendente`, a API consulta `requiredActions` na admin API. Falha dessa consulta: 502 `Não foi possível confirmar o login.` e a situação não muda. Só passa a `ativo` quando `UPDATE_PASSWORD` não está na lista. A auditoria desse campo usa como ator o próprio `usuario` da sessão. Se a ação ainda está lá, a situação permanece `convite_pendente`. Resposta `{ tipo, email, situacao, papel }`. `papel` é o do profissional, ou o de realm no caso do administrador. Os ids de `usuario` e `profissional` são `crypto.randomUUID()`.

Cada criação e cada campo alterado no PATCH grava uma linha em `auditoria` só depois do commit: `autor_id` (o `gestao` da sessão), `quando`, ficha `profissional`, `ficha_id`, `acao`, `campo`, `valor_anterior` e `valor_novo`. Criação usa `acao` `criar` e valor anterior nulo. Alteração de campo, senha temporária e passagem para `ativo` usam `acao` `editar`. A nova senha temporária grava o campo `senha_temporaria` com os dois valores nulos. O segredo não entra. Na passagem para `ativo`, `autor_id` é o próprio `usuario` da sessão. Corpo de erro de toda resposta 4xx e 5xx: `{ "mensagem": "<frase>" }`. A tela mostra `mensagem`.

O id ausente em PATCH, GET e senha temporária é 404 `Profissional não encontrado.`

`AppModule` registra os controllers novos e continua com `HealthController`.

Admin do Keycloak: `KEYCLOAK_ADMIN` e `KEYCLOAK_ADMIN_PASSWORD` lidos de `process.env`. Os valores no compose da API são os literais já commitados em `KC_BOOTSTRAP_ADMIN_USERNAME` e `KC_BOOTSTRAP_ADMIN_PASSWORD`. O código-fonte TypeScript não contém o valor.

### Gestão

Arquivos novos sob `apps/gestao/app/cadastros/profissionais/`:

- `page.tsx` lista nome, e-mail, CBO, papel, conselho, unidade e situação, com link para a ficha e para `/cadastros/profissionais/novo`.
- `novo/page.tsx` formulário com os oito campos. Ao escolher o CBO, chama `GET /cbos/:codigo` e mostra papel e conselho só leitura. Salvar chama `POST /profissionais`. A senha fica só no estado do React dessa tela, nunca na URL nem no `sessionStorage`. Ela mostra `senhaTemporaria`, a frase `Esta senha não aparece de novo.` e o endereço `http://localhost:3012/entrar`. Recarregar a página perde a senha e mostra `A senha temporária já foi exibida.`
- `[id]/page.tsx` edita os oito campos, mostra situação só leitura e, se `convite_pendente`, o botão `Nova senha temporária`.
- `sessao.ts` faz o fluxo authorization code com PKCE S256 no cliente público `todasaude-web`, redirect `http://localhost:3013/cadastros/profissionais`. Sem token, a rota redireciona para `${NEXT_PUBLIC_KEYCLOAK_URL}/realms/todasaude/protocol/openid-connect/auth`. O token fica em `sessionStorage` na chave `todasaude.gestao.token`. 403 mostra `Sem permissão para cadastrar profissional.` e não mostra o formulário.

Rótulos: Nome, E-mail, CBO, Número do conselho, UF do conselho, Unidade, Equipe, Microárea, Papel, Conselho, Situação.

`NEXT_PUBLIC_KEYCLOAK_URL` é `http://localhost:8080` nos composes de `apps/gestao` e `apps/atendimento`. A API, dentro do compose, continua com `KEYCLOAK_URL=http://keycloak:8080` e `KEYCLOAK_REALM=todasaude`. `services/api/docker-compose.yml` define `KEYCLOAK_ADMIN` e `KEYCLOAK_ADMIN_PASSWORD` com os mesmos literais já escritos em `KC_BOOTSTRAP_ADMIN_USERNAME` e `KC_BOOTSTRAP_ADMIN_PASSWORD` no compose do Keycloak. O TypeScript só lê `process.env`.

### Atendimento

Único acréscimo: `apps/atendimento/app/entrar/page.tsx`. Sem `code`, redireciona para o authorization endpoint do realm com PKCE S256, cliente `todasaude-web` e `redirect_uri` `http://localhost:3012/entrar`. Com `code`, troca pelo token e chama `GET /eu`. Se a situação é `ativo`, mostra `Senha definida.` Se permanece `convite_pendente`, mostra `A troca de senha não foi concluída.` Não há formulário de profissional. `apps/atendimento/app/page.tsx` não muda.

### Cliente HTTP

`packages/api-client/src/profissionais.ts` exporta funções para as rotas acima, usando `urlDaApi`. Não guarda token.

## File Change Summary

- `services/api/db/001_profissional.sql` — cria `cbo` e `profissional` e acrescenta colunas
- `services/api/src/db/migrate.ts` — aplica o SQL uma vez e semeia o CBO
- `services/api/src/db/pool.ts` — pool `pg`
- `services/api/src/profissionais/cbo.ts` — derivação
- `services/api/src/profissionais/profissionais.controller.ts` — rotas da ficha e dos CBOs
- `services/api/src/profissionais/profissionais.service.ts` — transação, Keycloak e auditoria
- `services/api/src/auth/guard.ts` — Bearer e papéis
- `services/api/src/eu.controller.ts` — `GET /eu`
- `services/api/src/app.module.ts` — registra os controllers
- `services/api/src/main.ts` — migra antes de escutar
- `services/api/package.json` — dependência `pg`
- `services/api/docker-compose.yml` — `KEYCLOAK_ADMIN` e `KEYCLOAK_ADMIN_PASSWORD`
- `apps/gestao/docker-compose.yml` — `NEXT_PUBLIC_KEYCLOAK_URL`
- `apps/atendimento/docker-compose.yml` — `NEXT_PUBLIC_KEYCLOAK_URL`
- `services/api/test/profissionais.test.ts` — casos da seção Plano de testes
- `packages/contracts/src/profissional.ts` — Zod
- `packages/contracts/src/index.ts` — reexporta
- `packages/api-client/src/profissionais.ts` — cliente HTTP
- `apps/gestao/app/cadastros/profissionais/page.tsx` — lista
- `apps/gestao/app/cadastros/profissionais/novo/page.tsx` — criar e mostrar a senha
- `apps/gestao/app/cadastros/profissionais/[id]/page.tsx` — editar
- `apps/gestao/app/cadastros/profissionais/sessao.ts` — PKCE
- `apps/atendimento/app/entrar/page.tsx` — troca de senha concluída
Nada é removido. O realm não é editado.

## Migrations & compatibilidade

Uma migração aditiva sobre as tabelas da ficha de acesso. Cria `cbo` e `profissional` e acrescenta colunas em `usuario` e `auditoria`. Não recria essas duas tabelas e não mexe em `paciente`. A versão fica em `schema_migracao`. A janela de risco é o bootstrap da API: se o CSV não for lido, o processo não escuta.

## Rollback

Parar a API. Apagar a linha `001_profissional.sql` de `schema_migracao`. Em seguida: `drop table profissional; drop table cbo;` e remover `usuario.criado_em`, `auditoria.valor_anterior` e `auditoria.valor_novo`. Não apagar `usuario`, `auditoria`, `paciente` nem `schema_migracao`. Usuários criados no realm `todasaude` pelo admin da API permanecem no Keycloak; apagá-los é passo manual no realm, fora deste script. Não há produção desta ficha em 7 dez 2026. O arquivo de realm não entra no rollback.

## Verificação pós-deploy

No banco `todasaude`, depois do bootstrap:

```sql
select count(*) from cbo;
```

O resultado é 83. Em seguida, `select situacao from usuario where email = '<e-mail criado>'` devolve `convite_pendente` antes de `GET /eu` e `ativo` depois. Não é regra de faturamento.

## Plano de testes

Arquivo `services/api/test/profissionais.test.ts`, runner `node:test`. No host, a conexão é a `DATABASE_URL` do compose da API com o host trocado para `127.0.0.1`, porque a porta 5432 está publicada. Keycloak admin e o JWKS são falsos injetados: o teste não espera o Keycloak real e não abre browser. O arquivo de realm é lido do disco para afirmar `username` `gestao`, e-mail `gestao@todasaude.local` e papel `gestao`. O falso registra `username` igual ao e-mail em minúsculas.

- Critério 1: token `gestao` no POST recebe 201, `convite_pendente` e `senhaTemporaria`; GET por id não contém `senhaTemporaria` e devolve a ficha. PATCH altera o nome e a auditoria tem o campo `nome`.
- Critério 2: o falso registra `temporary` e `UPDATE_PASSWORD`. Com a ação ainda presente, `GET /eu` mantém `convite_pendente` e um novo POST de senha temporária devolve outra senha. Com `requiredActions` vazio, a linha passa a `ativo` e a auditoria de `situacao` tem o próprio usuário como ator. Outro POST de senha temporária responde 409 `A senha já foi definida.` A auditoria de `senha_temporaria` tem os dois valores nulos.
- Critério 3: cada papel `medicina`, `enfermagem`, `odontologia`, `apoio`, `vigilancia` e `gestao_unidade` recebe 403 no POST, com `mensagem` `Sem permissão para cadastrar profissional.` O papel `medicina` recebe o mesmo 403 em GET, PATCH e senha temporária. Sem Bearer, GET responde 401 `Sessão inválida.`
- Critério 4: POST com `225130` persiste `medicina` e `CRM`. POST com `999999`, `medico` e `22513` responde 400 `CBO fora do catálogo.` `derivarCbo("000000")` retorna `null`, e um catálogo de teste com esse código também responde 400. O schema Zod descarta campo desconhecido; um corpo com `papel: "apoio"` e CBO `225130` grava `medicina`.
- Critério 5: segundo POST com o mesmo e-mail em maiúsculas responde 409 `E-mail já cadastrado como profissional.` O e-mail gravado está em minúsculas. POST com número ` 12345` e outro com `12345`, mesmo conselho e UF, responde 409 `Número de conselho já cadastrado.` PATCH com e-mail ou conselho já usados responde os mesmos 409.

O mesmo arquivo importa o Zod e recusa nome vazio. Não há Playwright no repo. O teste não dirige o browser: `/entrar` está especificado acima, e `apps/atendimento/app/page.tsx` não ganha formulário.

## Technical Decisions

- Cadastro na gestão, não no atendimento. Decisão de 7 dez 2026 nesta spec, alinhada a `../../../documentos/ESPECIFICACAO-CADASTROS.md` seção 4.3 e à proibição em `openspec/changes/app-atendimento/specs/conduta/spec.md`.
- Unidade, equipe e microárea são texto obrigatório na ficha. Não nasce lista de território.
- A senha é temporária, gerada pela API, mostrada uma vez. O Keycloak troca no primeiro acesso. Não há SMTP no compose, então não há e-mail.
- O dado de login persistido é o e-mail. A senha não tem coluna.
- Derivação só na API, como em `openspec/changes/app-gestao/design.md`.
- SQL e `pg`. Sem ORM.
- Inativar, bloquear login e motivo ficam na #14. Esta spec não cria rota de inativação.
- Serviço social não entra: o CSV não tem o código, e a #13 já cobre a ausência no formulário.
- Administrador, paciente e autocadastro ficam fora.

## Coding Standards

TypeScript, App Router no Next e Nest no serviço, como o resto do repo. A API é o único escritor. Validação no Zod de `packages/contracts`. Cor, se o botão usar o pacote, sai de `packages/ui/src/index.ts` (`marinho`, `teal`). Sem MapLibre, sem rota de paciente, sem campo além dos oito, sem apagar ficha.
