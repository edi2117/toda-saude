# Cadastrar campanha de promoção à saúde — Spec

## References
- Card: [#44](https://github.com/edi2117/toda-saude/issues/44) — repo `edi2117/toda-saude`
- PRD: não há

## Execution
- Repo: `edi2117/toda-saude` (working dir `toda-saude-municipal-ia/` no workspace)
- Base branch: `main` (`origin/main` `b26ac70`, depois do merge das #39 e #1; no planejamento era `cbdc573`). Este workspace não tem branch `dev`.
- Feature branch: `feat/44-cadastrar-campanha`, cortada de `origin/main`. Não implementar em cima de `feat/39-crud-profissional` nem de `feat/24-login`.

## Requisitos & critérios de aceite

Quem tem o papel `gestao` cadastra e lê a campanha. Outro papel recebe 403 e nada é gravado. Sem token válido, 401 e nada é gravado — inclusive com arquivo no corpo: a sessão é checada antes do upload.

1. Dado um token `gestao`, título, subtítulo, início, fim e descrição preenchidos, fim depois do início, e exibir na web desmarcado, quando salva sem imagem, então a API responde 201, a linha fica com `imagem_chave` nula, o MinIO não é chamado, o toast `Campanha salva com sucesso.` aparece no canto inferior esquerdo e continua visível quando a tela abre `/cadastros/campanhas`, e a lista mostra o título dessa campanha, as datas como `DD/MM/AAAA` e a coluna Folder com `Não`.
2. Dado um pedido inválido — exibir na web marcado sem imagem, campo de texto vazio depois do trim, fim igual ou anterior ao início, data que não existe no calendário, texto acima do limite, imagem acima de 5000000 bytes, ou imagem cujos bytes não são JPEG, PNG nem WebP — quando salva, então nada é gravado, o MinIO não é chamado, a API responde 400 e o toast mostra a `mensagem` devolvida, que é sempre uma destas:
   - texto: `Preencha Título.`, `Preencha Subtítulo.` e `Preencha Descrição.` quando vazio; `Título aceita no máximo 120 caracteres.`, `Subtítulo aceita no máximo 160 caracteres.` e `Descrição aceita no máximo 4000 caracteres.` quando passa do limite;
   - data: `Preencha Início.` e `Preencha Fim.` quando vazio; `Início inválido.` e `Fim inválido.` quando não é dia real do calendário; `A data de fim tem que ser depois da data de início.` quando o fim não é estritamente posterior;
   - exibir na web: `Informe se a campanha aparece na web.`
   - imagem: `Para exibir na web, a imagem do folder é obrigatória.`, `A imagem aceita no máximo 5 MB.` e `A imagem tem que ser JPEG, PNG ou WebP.`
3. Dado o clique em `Salvar campanha`, quando o pedido ainda não voltou, então o botão fica inativo. Se a resposta não for sucesso, o botão volta a aceitar clique e o toast mostra a `mensagem`. Se for sucesso, o botão permanece inativo até a lista abrir. Dois pedidos HTTP seguidos criam duas campanhas: o servidor não deduplica; a trava é o botão.
4. Dado alguém sem sessão que abre `/cadastros/campanhas` ou `/cadastros/campanhas/novo` no navegador, quando conclui o login no Keycloak, então volta para a mesma página que pediu, e não para a lista de profissionais; e quem entra por `/cadastros/profissionais`, `/cadastros/profissionais/novo` ou `/cadastros/profissionais/<id>` continua voltando para a página de origem, como hoje. Em qualquer outra rota, o `?code=` não é trocado.

Fora destes quatro, o contrato também exige, porque foram decididos para o implementador não escolher:

- Imagem presente com exibir na web desmarcado é gravada. A chave fica `campanha/{id}/{uuid}.{ext}` no balde `fotos`, e a lista mostra Folder `Sim`.
- A lista não devolve a chave nem uma URL; devolve `temImagem: boolean`. A página pública, vaga, inscrição, edição, inativação e exclusão não entram.
- Data de início no passado é válida: campanha já começada continua cadastrável.
- A tela entra pelo menu de administração que já existe (`shell-administracao.tsx:33-35`), que aponta para `/cadastros/campanhas` e `/cadastros/campanhas/novo`; nenhum link novo é criado.

## Premissas medidas

Medidas em 14 dez 2026, contra `origin/main` `b26ac70` (remedidas depois do merge das #39 e #1), o ambiente local desta sessão e as dependências instaladas em `node_modules/.pnpm`.

- No `main` as telas de campanha existem como stub `TelaEspera` (`cadastros/campanhas/page.tsx` e `novo/page.tsx`), sem lista nem formulário · `ls apps/gestao/app/cadastros/campanhas` · esta spec substitui o conteúdo dos dois arquivos · 14/12/2026.
- `apps/gestao/app/page.tsx` não existe no `main`; a home é `apps/gestao/app/(publico)/page.tsx`, e o menu de administração já aponta para `/cadastros/campanhas` e `/cadastros/campanhas/novo` em `cadastros/pacientes/shell-administracao.tsx:33-35` · `ls apps/gestao/app` · não há link a criar; as telas entram dentro do shell existente · 14/12/2026.
- `services/api/package.json` no `main` não declara cliente S3 nem `@types/multer`; `@nestjs/platform-express` ^11.1.6 está lá · `git show origin/main:services/api/package.json` · dependência nova é só `@aws-sdk/client-s3` · 14/12/2026.
- `multer` não resolve a partir de `services/api` (pnpm estrito), mas existe como dependência de `@nestjs/platform-express` · `node -e "require.resolve('multer',{paths:['./services/api']})"` · `MODULE_NOT_FOUND`; `node_modules/.pnpm/multer@2.5.0` presente · 14/12/2026.
- `@nestjs/platform-express` 11.2.12 traz o próprio `MulterOptions` e `@UploadedFile()` sem tipo · `node_modules/.pnpm/@nestjs+platform-express@11.2.12*/…/multer/interfaces/multer-options.interface.d.ts` · não é preciso `@types/multer`; o tipo do arquivo é declarado no serviço · 14/12/2026.
- `multer` 2.5.0 trata `limits.fileSize` como máximo permitido (soma 1 ao limite do busboy) · `node_modules/.pnpm/multer@2.5.0/lib/make-middleware.js:118-119` · `fileSize: 5_000_000` aceita exatamente 5000000 bytes e recusa 5000001 com `LIMIT_FILE_SIZE` · 14/12/2026.
- `@nestjs/platform-express` converte erro do multer em `PayloadTooLargeException` (413) e responde com o corpo padrão do Nest, não `{ mensagem }` · `…/multer/multer/multer.utils.js` (`transformException`) · o filtro do card é obrigatório para o corpo sair no contrato da API · 14/12/2026.
- `@nestjs/core` 11.2.12 chama o filtro sem `try`, e o `throw` de dentro de um filtro não volta ao `BaseExceptionFilter` · `node_modules/.pnpm/@nestjs+core@11.2.12*/…/exceptions/exceptions-handler.js` e `router/router-proxy.js` · o filtro responde ele mesmo, sem relançar · 14/12/2026.
- `BaseExceptionFilter.catch` responde `HttpException` com `reply(res, isObject(resposta) ? resposta : { statusCode, message }, status)`; `HttpAdapterHost` é injetável em filtro · `…/exceptions/base-exception-filter.js:20-33` · o filtro copia essa resposta para o caso que passa adiante, sem herdar · 14/12/2026.
- No Nest o guard roda antes do interceptor, e o interceptor antes do handler · ordem de execução do `@nestjs/core`, e `profissionais.controller.ts:31-38` mostra a checagem no início do handler quando não há interceptor · o upload de um anônimo precisa de guard · 14/12/2026.
- `apps/gestao/package.json` no `main` depende só de Next, React e `@todasaude/api-client` · `git show origin/main:apps/gestao/package.json` · não há biblioteca de toast · 14/12/2026.
- `services/api/src/db/migrate.ts` já tem `registrada` (`:54`, não exportada), `aplicarArquivo` (`:59`), `VERSAO_FICHA` (`:5`), `caminhoDaFicha` (`:9`) e um segundo bloco em `migrar` (`:100`); o `001` só roda quando não está registrado (`:75`) · `git show origin/main:services/api/src/db/migrate.ts` · este card troca o `aplicarArquivo` por `aplicarSePendente` e o bloco do `002` pelo laço · 14/12/2026.
- `services/api/db/` no `main` tem `001_profissional.sql` e `002_profissional_ficha.sql` · `git ls-tree -r --name-only origin/main | grep 'services/api/db'` · o laço aplica os que faltarem; no banco local os dois nomes já estão em `schema_migracao` · 14/12/2026.
- A #39 já está no `main` (`b26ac70`): o `migrar` dela, com `registrada`, `aplicarArquivo`, `VERSAO_FICHA` e `caminhoDaFicha`, e o `002_profissional_ficha.sql` são o ponto de partida, não um merge futuro · `git log --oneline cbdc573..origin/main` · o fim de `## Migrations & compatibilidade` descreve a troca sobre eles · 14/12/2026.
- Nenhum SQL do `main` cria `schema_migracao`; no banco local a tabela existe porque `001_cadastro_acesso.sql` já rodou · `docker exec todasaude-postgres psql -U todasaude -d todasaude -tAc "select nome from schema_migracao"` · `001_cadastro_acesso.sql`, `001_profissional.sql`, `002_profissional_ficha.sql` · 14/12/2026.
- `services/api/src/main.ts:11` chama `migrar` no boot e `:13` registra `AppModule.register({ pool, portas: portasDoAmbiente() })` · `git show origin/main:services/api/src/main.ts` · um SQL inválido impede a API de subir · 14/12/2026.
- `services/api/src/auth/guard.ts:17` e `:22` dão 401 `Sessão inválida.`; `:30` dá 403 `Sem permissão para cadastrar profissional.`; `:113` consulta o Keycloak para resolver o usuário · `git show origin/main:services/api/src/auth/guard.ts` · a mensagem do 403 é fixa hoje, e cada chamada custa uma consulta · 14/12/2026.
- `services/api/src/profissionais/criar.ts:56-60` valida com `safeParse` e responde 400 com `issues[0].message`; `:126` faz `commit` e `:143-148` grava `auditoria` com `pool.query` **depois** do `commit` · `git show origin/main:services/api/src/profissionais/criar.ts` · a ordem de auditoria daqui não serve para este card · 14/12/2026.
- `services/api/src/profissionais/criar.ts:43-48` carrega o contrato com import dinâmico (`importarModulo`) porque `packages/contracts` é ESM e o `tsconfig` da API é commonjs · `git show origin/main:services/api/src/profissionais/criar.ts` · o port do contrato da campanha repete o truque · 14/12/2026.
- `packages/contracts/src/profissional.ts:33-42` tem o helper `texto(rotulo, maximo)`, não exportado; `:44` monta `corpoProfissional` com zod · `git show origin/main:packages/contracts/src/profissional.ts` · o helper é reusado, exportado · 14/12/2026.
- `services/api/src/db/pool.ts:8` cria o `Pool` sem `types`/`setTypeParser` · `git show origin/main:services/api/src/db/pool.ts` · o `pg` devolve `date` como `Date`, então a spec manda o SQL devolver texto com `to_char` · 14/12/2026.
- `services/api/src/profissionais/profissionais.controller.ts:72-81` é o `chamar` que traduz `ErroHttp` para `{ mensagem }`; só o handler o executa · `git show origin/main:services/api/src/profissionais/profissionais.controller.ts` · o guard precisa do mesmo `try/catch` · 14/12/2026.
- `apps/gestao/app/cadastros/profissionais/sessao.ts:3` fixa `REDIRECT` em `http://localhost:3013/cadastros/profissionais` e `:35` só troca o `code` quando `atual.pathname === "/cadastros/profissionais"`; `:40` exige o verificador do PKCE · `git show origin/main:apps/gestao/app/cadastros/profissionais/sessao.ts` · sem mudança, quem entra por `/cadastros/campanhas` volta para profissionais · 14/12/2026.
- `esquecerToken` está em `sessao.ts:21`, não em `acesso.ts`; `acesso.ts:6` exporta `SEM_PERMISSAO`, `:8` `urlDaApiPublica` e `:18` `useSessao` · `git show origin/main:apps/gestao/app/cadastros/profissionais/{sessao,acesso}.ts` · a tela importa dos dois arquivos · 14/12/2026.
- O cliente `todasaude-web` do Keycloak aceita `http://localhost:3013/*` · `git show origin/main:dev/keycloak/realm/todasaude-realm.json | jq '.clients[] | select(.clientId=="todasaude-web")'` · o redirect derivado do caminho é aceito sem mexer no realm; fora do local, o curinga é dívida · 14/12/2026.
- `dev/compartilhado/docker-compose.yml:136-138` cria os baldes `fotos`, `planos-de-parto` e `anexos`; `:130-131` mostra que as credenciais do `minio-init` são o root · `git show origin/main:dev/compartilhado/docker-compose.yml` · não há balde `campanhas` nem usuário de serviço · 14/12/2026.
- `services/api/docker-compose.yml:33-35` define `S3_ENDPOINT` `http://minio:9000`, `S3_ACCESS_KEY` `todasaude` e `S3_SECRET_KEY` `todasaude-minio`, que são as do root · `git show origin/main:services/api/docker-compose.yml` · a credencial da API é a root desde antes deste card · 14/12/2026.
- No MinIO local os baldes são `anexos/`, `fotos/` e `planos-de-parto/` · `docker exec todasaude-minio mc ls local` · não há balde novo a criar · 14/12/2026.
- No Postgres local não há tabela `campanha` · `docker exec todasaude-postgres psql -U todasaude -d todasaude -c "\dt"` · 8 tabelas, sem `campanha` · 14/12/2026.
- A tabela `auditoria` tem `id`, `quando`, `autor_id`, `ficha`, `ficha_id`, `acao`, `campo`, `valor_anterior`, `valor_novo`, sem FK para o registro auditado · `… -c "\d auditoria"` · `ficha = 'campanha'` com `ficha_id` livre é aceito · 14/12/2026.
- As duas telas de campanha e o menu já estão no `main` depois do merge da #39 (`cadastros/campanhas/page.tsx` e `novo/page.tsx` como `TelaEspera`, menu em `cadastros/pacientes/shell-administracao.tsx:33-35`) · `ls apps/gestao/app/cadastros/campanhas` · este card substitui o conteúdo dos dois arquivos e não toca no shell · 14/12/2026.
- A spec da `feat/39` reserva `services/api/db/003_profissional_foto.sql`, `services/api/src/arquivos/portas.ts` (token `todasaude.arquivos`) e `services/api/src/arquivos/minio.ts` com URL pré-assinada, e declara `multer`, `@types/multer` e `@aws-sdk/s3-request-presigner` · `planning/39-crud-profissional/spec.md:273-292` · esta spec desvia para `004_campanha.sql` e para `campanhas/{arquivos,minio}.ts` · 14/12/2026.
- O `main` ainda não tem `services/api/src/arquivos/` nem `003_profissional_foto.sql`; só a spec da #39 os descreve · `ls services/api/src services/api/db` · o adaptador da campanha fica em `campanhas/` e a migration é `004` · 14/12/2026.
- A `origin/feat/24-login` traz `services/api/migrations/001_cadastro_acesso.sql`, que cria `schema_migracao`, `usuario`, `auditoria` e `paciente`, e um migrador próprio, `services/api/src/db/migrar.ts` · `git ls-tree -r --name-only origin/feat/24-login | grep -E 'migrations|migrar'` e `git show origin/feat/24-login:services/api/migrations/001_cadastro_acesso.sql` · diretório e arquivo diferentes de `services/api/db/migrate.ts`, sem colisão de nome · 14/12/2026.
- `apps/gestao/test/` tem dois testes que leem fonte (`site-publico.test.ts`, `administracao.test.ts`), com `// @ts-nocheck` na primeira linha e runner `node --experimental-strip-types --test` · `ls apps/gestao/test` · há precedente para o teste de tela · 14/12/2026.

## Technical Overview

A ficha nasce em `POST /campanhas` (multipart) e aparece em `GET /campanhas`. O corpo de texto é validado pelo contrato zod de `packages/contracts`, como o profissional. A imagem, quando existe, vai para o balde `fotos` que o MinIO já tem, com chave `campanha/{id}/{uuid}.{ext}`, e o tipo é o que os bytes dizem, não o que o cliente declara. Não nasce balde nem URL pré-assinada: este card não mostra o folder.

Quem entra sem token é barrado por um guard antes de o arquivo ser lido, porque o interceptor do multer roda antes do handler. O erro do interceptor é traduzido por um filtro que responde ele mesmo, sem relançar dentro do próprio filtro.

O toast vive no layout, fixo no canto inferior esquerdo, por 5 segundos. O sucesso chama o aviso e em seguida `router.push` para a lista, para o layout não desmontar. `window.location.assign` apagaria o aviso.

## Implementation Details

### Contrato

`packages/contracts/src/profissional.ts` linha 33 ganha `export` no `texto` e nada mais muda.

`packages/contracts/src/campanha.ts`:

```ts
import { z } from "zod";
import { texto } from "./profissional.ts";

const DIA = /^\d{4}-\d{2}-\d{2}$/;

function diaReal(valor: string) {
  const data = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

function dia(rotulo: string) {
  return z
    .string({ required_error: `Preencha ${rotulo}.`, invalid_type_error: `Preencha ${rotulo}.` })
    .min(1, `Preencha ${rotulo}.`)
    .regex(DIA, `${rotulo} inválido.`)
    .refine(diaReal, `${rotulo} inválido.`);
}

export const corpoCampanha = z
  .object({
    titulo: texto("Título", 120),
    subtitulo: texto("Subtítulo", 160),
    descricao: texto("Descrição", 4000),
    inicio: dia("Início"),
    fim: dia("Fim"),
    exibirNaWeb: z.enum(["true", "false"], {
      errorMap: () => ({ message: "Informe se a campanha aparece na web." }),
    }),
  })
  .superRefine((valor, ctx) => {
    if (!DIA.test(valor.fim) || !diaReal(valor.fim)) return;
    if (valor.fim <= valor.inicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fim"],
        message: "A data de fim tem que ser depois da data de início.",
      });
    }
  });

export type CorpoCampanha = z.infer<typeof corpoCampanha>;
```

O `.min(1)` vem antes do `.regex` para o campo vazio dizer `Preencha Início.`, e não `Início inválido.` `packages/contracts/src/index.ts` reexporta `corpoCampanha` e o tipo. A comparação é de string ISO, então `fim` no mesmo dia cai na mensagem do fim.

### API

`exigirGestao` ganha um terceiro argumento opcional, a mensagem do 403. O padrão continua `Sem permissão para cadastrar profissional.` Quem não passar o argumento não muda. Campanha passa `Sem permissão para cadastrar campanha.`

`services/api/src/campanhas/arquivos.ts`:

```ts
export const ARQUIVOS_CAMPANHA = Symbol("arquivos-campanha");

export type PortasArquivo = {
  guardar(entrada: { chave: string; bytes: Buffer; tipo: string }): Promise<void>;
  apagar(entrada: { chave: string }): Promise<void>;
};
```

O balde não é parâmetro: `minioDaCampanha()` fixa `fotos` e recusa, com `Error`, qualquer chave que não comece com `campanha/`, em `guardar` e em `apagar`. O adaptador não aceita balde nem prefixo que venha do chamador.

O arquivo fica em `campanhas/`, e não em `arquivos/`, de propósito: a `feat/39-crud-profissional` já especifica `services/api/src/arquivos/portas.ts` (token `todasaude.arquivos`) e `services/api/src/arquivos/minio.ts` com URL pré-assinada, e os dois contratos não cabem no mesmo arquivo sem um lado perder. Com os adaptadores separados, o merge não conflita; a unificação fica para quando a `feat/39` estiver no `main`.

`services/api/src/campanhas/minio.ts` exporta `minioDaCampanha(): PortasArquivo`. Dependência nova, só em `services/api`: `@aws-sdk/client-s3`, instalada com `pnpm add -F @todasaude/api @aws-sdk/client-s3`. Não instalar o presigner nem o cliente `minio`. Cliente com `region: "us-east-1"`, `forcePathStyle: true`, `endpoint: process.env.S3_ENDPOINT`, credenciais `S3_ACCESS_KEY` e `S3_SECRET_KEY`. `guardar` é `PutObject` no balde `fotos`, `ContentType` igual a `tipo`. `apagar` é `DeleteObject`. Env ausente na chamada lança `Error`. Não logar a chave secreta nem a URL assinada.

`AppModule.register` passa a receber `arquivos: PortasArquivo` e a prover `ARQUIVOS_CAMPANHA`. `main.ts` linha 13 fica `AppModule.register({ pool, portas: portasDoAmbiente(), arquivos: minioDaCampanha() })`. O CORS não muda.

`services/api/src/campanhas/campanha.guard.ts`, `@Injectable()`, injeta `POOL` e `PORTAS`, lê `authorization` do request e chama `exigirGestao(autorizacao, deps, "Sem permissão para cadastrar campanha.")`; `ErroHttp` vira `HttpException({ mensagem }, status)`, como no `chamar` de `profissionais.controller.ts:72-81`.

`services/api/src/campanhas/campanhas.controller.ts`: `@UseGuards(CampanhaGuard)` no POST, antes do `@UseInterceptors`, e o `chamar` privado nos dois métodos, copiado do profissional. `listarCampanhas` e `criarCampanha` chamam `exigirGestao` com a mensagem de campanha antes de qualquer `select` ou `guardar`: o guard é a barreira contra o upload anônimo, e a chamada do serviço é o contrato de quem o invoca direto. Não há `GET /campanhas/:id`, `PATCH` nem `DELETE`.

No POST: `@UseInterceptors(FileInterceptor("imagem", { limits: { fileSize: 5_000_000, files: 1, fields: 6, fieldSize: 40_000, parts: 7 } }))` e `@UseFilters(ImagemInvalidaFilter)`. `FileInterceptor` vem de `@nestjs/platform-express`; não declarar `multer`. O arquivo entra como `@UploadedFile() imagem?: ArquivoRecebido`, com `type ArquivoRecebido = { buffer: Buffer }` declarado em `campanhas.service.ts`. Os campos de texto entram em `@Body()`.

`services/api/src/campanhas/imagem.filter.ts`, `@Catch()` com `implements ExceptionFilter`, injeta `HttpAdapterHost`, aplicado só no POST. Ele **não herda nem relança**: responde pelo `adapter` em todos os casos.

1. `erro` é `HttpException` e o corpo dela tem a chave `mensagem` → `adapter.reply(resposta, corpo, status)`. É a mesma resposta que o Nest daria; o 400 do contrato, o 401 e o 403 do guard e os 503 passam por aqui.
2. `erro` é `HttpException` com status 413 → `adapter.reply(resposta, { mensagem: "A imagem aceita no máximo 5 MB." }, 400)`.
3. `erro` é `HttpException` com status 400 e corpo sem `mensagem` → `adapter.reply(resposta, { mensagem: "Não foi possível ler o formulário." }, 400)`. É o caso de campo de arquivo com nome errado, partes ou campos acima do limite.
4. `erro` é `HttpException` de outro status e sem `mensagem` → `adapter.reply(resposta, corpo, status)`, o corpo como veio: status e mensagem originais, sem inventar texto.
5. Qualquer outro erro → `Logger.error(\`${erro?.name}: ${erro?.message}\`)`, sem o objeto inteiro (o corpo do pedido não vai para o log), e `adapter.reply(resposta, { statusCode: 500, message: "Internal server error" }, 500)`.

`services/api/src/campanhas/campanhas.service.ts` exporta `carregarCorpoCampanha(diretorio)` com o mesmo `importarModulo` de `criar.ts:38-48`, apontando para `../../../../packages/contracts/src/campanha.ts`, e devolve `EsquemaCorpoCampanha`, que é o `EsquemaCorpo` de `criar.ts:22-28` com os campos da campanha.

Ordem de `criarCampanha`, sem pular passo:

1. `exigirGestao` com a mensagem de campanha. 401 e 403 saem antes de olhar o arquivo.
2. `safeParse` do corpo. Falha: 400 com `issues[0].message`.
3. `exibirNaWeb === "true"` sem arquivo: 400 `Para exibir na web, a imagem do folder é obrigatória.` O MinIO não é chamado.
4. Com arquivo, nesta ordem: `buffer.length < 1` ou `buffer.length > 5_000_000` → 400 `A imagem aceita no máximo 5 MB.`; depois o tipo pelos primeiros bytes — `ff d8 ff` é `image/jpeg` e `jpg`, `89 50 4e 47 0d 0a 1a 0a` é `image/png` e `png`, `52 49 46 46` nos bytes 0–3 com `57 45 42 50` nos bytes 8–11 é `image/webp` e `webp`; qualquer outro → 400 `A imagem tem que ser JPEG, PNG ou WebP.` O `mimetype` declarado não é consultado. Sem arquivo e exibir desmarcado: segue com chave nula.
5. Gera `id` com `randomUUID`. Com arquivo, `guardar` com chave `campanha/${id}/${randomUUID()}.${ext}`, `bytes` e `tipo` do passo 4. Falha: 503 `Não foi possível guardar a imagem.` Nenhuma linha.
6. Na mesma transação: `insert` em `campanha` e `insert` em `auditoria` no mesmo `client`, antes do `commit`. Auditoria: `ficha` `campanha`, `acao` `criar`, `ficha_id` o id, `autor_id` o `usuarioId` de `exigirGestao`, `campo` nulo, `valor_anterior` nulo, `valor_novo` nulo.
7. Se o `commit` falhar e houve `guardar`, `apagar` com a mesma chave. Falha do `apagar` não muda a resposta. 503 `Não foi possível cadastrar a campanha.` Sem linha. O objeto pode ficar no balde, sem referência: é a dívida registrada no fim desta spec.

Resposta 201 e cada item do GET:

```ts
{
  id: string;
  titulo: string;
  subtitulo: string;
  inicio: string; // YYYY-MM-DD
  fim: string;
  descricao: string;
  exibirNaWeb: boolean;
  temImagem: boolean; // imagem_chave is not null
}
```

O `select` usa `to_char(inicio, 'YYYY-MM-DD') as inicio` e o mesmo para `fim`, porque o `pg` sem `setTypeParser` devolveria `Date`. Não incluir `imagem_chave` nem URL. O GET ordena por `inicio`, depois `titulo`.

### Migração

`services/api/db/004_campanha.sql` cria só a tabela `campanha`:

- `id uuid primary key`
- `titulo text not null`, `subtitulo text not null`, `descricao text not null`
- `inicio date not null`, `fim date not null`
- `exibir_na_web boolean not null`
- `imagem_chave text`
- `check (fim > inicio)`
- `check (char_length(titulo) between 1 and 120)`
- `check (char_length(subtitulo) between 1 and 160)`
- `check (char_length(descricao) between 1 and 4000)`
- `check (not exibir_na_web or imagem_chave is not null)`

Não altera `auditoria`, `usuario` nem `profissional`. Não cria balde.

`migrate.ts` ganha um helper único, usado pelo 001 e por todos os SQL do diretório:

```ts
async function aplicarSePendente(
  pool: Pool,
  nome: string,
  aplicar: (client: PoolClient) => Promise<void>,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(915002)");
    const ja = await client.query("select 1 from schema_migracao where nome = $1", [nome]);
    if ((ja.rowCount ?? 0) > 0) {
      await client.query("commit");
      return;
    }
    await aplicar(client);
    await client.query("insert into schema_migracao (nome) values ($1)", [nome]);
    await client.query("commit");
  } catch (erro) {
    try {
      await client.query("rollback");
    } catch {
      // a transação já foi desfeita
    }
    throw erro;
  } finally {
    client.release();
  }
}
```

`migrar` passa a:

1. `aplicarSePendente(pool, VERSAO, ...)` com o corpo de hoje: valida as 83 linhas do CBO, executa `caminhoDoSql` e insere os CBOs. O `insert` em `schema_migracao` sai do corpo e fica no helper.
2. Para cada `*.sql` do diretório da migration (`path.dirname(caminhoDoSql(cwd))`), exceto `001_profissional.sql`, em ordem de nome: `aplicarSePendente(pool, nome, (client) => client.query(readFileSync(arquivo, "utf8")))`. É por aqui que o `002_profissional_ficha.sql`, hoje com bloco próprio, passa a entrar.
3. A trava vale para o 001 também, então dois boots ao mesmo tempo não colidem em nenhum dos arquivos. Nome em `schema_migracao` sem arquivo no diretório é ignorado — é o caso local de `001_cadastro_acesso.sql`, que não está neste repositório.

`aplicarArquivo`, `VERSAO_FICHA` e `caminhoDaFicha` saem do arquivo: o laço cobre o `002`, e um arquivo novo não exige código novo.

**O diretório `migrations/` não é deste laço.** A #24 traz o próprio migrador, `services/api/src/db/migrar.ts`, com os SQL em `services/api/migrations/` (`001_cadastro_acesso.sql`, que cria `schema_migracao`, `usuario`, `auditoria` e `paciente`). São dois arquivos e dois diretórios independentes; o único ponto comum é a tabela `schema_migracao`, que as duas implementações usam pelo `nome` do arquivo, sem colidir. Este card **não** cria `schema_migracao` e **não** mexe em `migrations/`: se a tabela não existir, o `select` do helper falha e a API não sobe, que é o mesmo comportamento do `main` hoje. A #24 precisa entrar antes, e a verificação pós-deploy cobre esse boot.

`registrada(pool, nome)` passa a ser exportada, para os testes; ela está no `main` sem `export` (`migrate.ts:54`) e o corpo não muda. O `003_profissional_foto.sql` que a spec da #39 descreve entra por este mesmo laço quando existir: esta spec usa `004_campanha.sql` justamente para não disputar o número `003`.

### Tela

`apps/gestao/app/cadastros/profissionais/sessao.ts` passa a derivar o destino do login do endereço atual, **a partir de uma lista explícita de rotas**, e não de qualquer caminho:

```ts
const ENTRADAS = [/^\/cadastros\/profissionais(\/|$)/, /^\/cadastros\/campanhas(\/|$)/];
const SEM_SESSAO = "http://localhost:3013/cadastros/profissionais";

function rotaDeEntrada(caminho: string) {
  return ENTRADAS.some((rota) => rota.test(caminho));
}

function redirectAtual() {
  return rotaDeEntrada(window.location.pathname)
    ? window.location.origin + window.location.pathname
    : SEM_SESSAO;
}
```

- A constante `REDIRECT` da linha 3 sai e entra `SEM_SESSAO` com o mesmo valor; as duas montagens do `redirect_uri` (linhas 58 e 72) passam a usar `redirectAtual()`. A linha 72 tem de usar o mesmo valor da linha 58, porque o Keycloak confere o `redirect_uri` na troca do `code`.
- A condição da linha 35 vira `if (codigo && rotaDeEntrada(atual.pathname))`: o `code` é trocado nas rotas da lista, inclusive `/cadastros/profissionais/<id>`, que hoje volta para a lista. Fora da lista, `?code=` é ignorado.
- A exigência do verificador do PKCE na linha 40 fica como está: sem verificador, a troca falha.

O resto do arquivo não muda. O realm aceita `http://localhost:3013/*`, então nenhuma configuração do Keycloak é tocada neste ambiente. A lista é a mesma que a dívida 4 manda cadastrar como URIs exatas de produção.

As duas rotas já existem no `main` como stub `TelaEspera`, e o menu já aponta para elas (`shell-administracao.tsx:33-35`): esta spec substitui o conteúdo de `apps/gestao/app/cadastros/campanhas/page.tsx` e de `apps/gestao/app/cadastros/campanhas/novo/page.tsx` e não toca no shell. Não há link a acrescentar — `apps/gestao/app/page.tsx` não existe mais.

As duas páginas são `"use client"`. Reusam `useSessao` e `urlDaApiPublica` de `../profissionais/acesso` e `esquecerToken` de `../profissionais/sessao`. Não importam `SEM_PERMISSAO`. 401 esquece o token e mostra `Sessão inválida.` 403 mostra a `mensagem` da API, que é `Sem permissão para cadastrar campanha.` No 401 o formulário **não** é limpo e não há navegação: os campos e o arquivo escolhido continuam na tela. O token esquecido só vale para a próxima carga da página — `useSessao` chama `entrar()` uma vez, no mount (`acesso.ts:19-27`) —, então um novo clique volta a receber 401, igual à tela de profissional. Reload recomeça o login e aí o digitado se perde; é limitação aceita e registrada em `## Technical Decisions`.

Lista: título `Campanhas`, link `Nova campanha` para `/cadastros/campanhas/novo`. Tabela com Título, Início, Fim, Folder (`Sim` ou `Não`, de `temImagem`) e Exibir na web (`Sim` ou `Não`). Datas em `DD/MM/AAAA`, formatadas de `YYYY-MM-DD` por `split("-").reverse().join("/")`. Lista vazia: `Nenhuma campanha cadastrada.` A linha não é link. Não há botão de editar, inativar ou apagar.

Formulário, título `Nova campanha`. Campos: Título, Subtítulo, Início (`input type="date"`), Fim (`input type="date"`), Descrição (`textarea`), checkbox `Exibir na web`, arquivo `Imagem do folder` com `accept="image/jpeg,image/png,image/webp"` e a legenda `JPEG, PNG ou WebP, até 5 MB`. Nenhum campo usa o atributo HTML `required`: o clique sempre chama a API, e o erro volta no toast. Botão `Salvar campanha`. `exibirNaWeb` no `FormData` é a string `true` ou `false`. O arquivo só entra no `FormData` se a pessoa escolheu um.

`gravando` começa falso. No clique, a primeira instrução o torna verdadeiro, antes do `await`. O botão usa `disabled={gravando}`. Resposta sem sucesso: `gravando` volta a falso e `mostrarAviso(mensagem)`. Sucesso: `gravando` permanece verdadeiro, `mostrarAviso("Campanha salva com sucesso.")` e `router.push("/cadastros/campanhas")`. Não usar `window.location.assign` nesse caminho.

`apps/gestao/app/aviso.tsx` é `"use client"` e exporta três coisas: `mostrarAviso(texto: string)`, `assinarAviso(ouvinte: (texto: string) => void): () => void` e o componente `Aviso`. A implementação é um módulo com `let ouvintes: Array<(texto: string) => void> = []`; `mostrarAviso` chama cada ouvinte; `assinarAviso` empilha e devolve a função que remove. `Aviso` usa `useState<string | null>`, assina no `useEffect` e limpa o texto com `setTimeout` de 5000 ms, guardando o id para cancelar no unmount. O `setTimeout` anterior é cancelado quando chega um aviso novo. O aviso fica `position: fixed; left: 16px; bottom: 16px`. Nada de Context, nada de biblioteca.

`apps/gestao/app/layout.tsx` monta `<Aviso />` dentro do `<body>`, fora da `div` de margem; o layout continua server component. Como o layout não desmonta no `router.push`, o sucesso continua visível na lista.

### Cliente

`packages/api-client/src/campanhas.ts` exporta `Campanha`, `listarCampanhas(base, token)` e `criarCampanha(base, token, formulario: FormData)`. `packages/api-client/src/index.ts` reexporta os três. Não editar `profissionais.ts`: o `pedir` de lá força `content-type: application/json`. `criarCampanha` manda `FormData` sem esse header, para o navegador definir o boundary, e não usa `JSON.stringify`. O tratamento de erro é o mesmo do `pedir` (`profissionais.ts:56-65`), copiado: corpo `{ mensagem: string }`, e falha de rede `{ ok: false, status: 0, mensagem: "A API ainda não respondeu." }`.

## File Change Summary

- `packages/contracts/src/campanha.ts` — schema `corpoCampanha` e o tipo.
- `packages/contracts/src/profissional.ts` — `export` no helper `texto`.
- `packages/contracts/src/index.ts` — reexporta o contrato da campanha.
- `services/api/db/004_campanha.sql` — cria `campanha`.
- `services/api/src/db/migrate.ts` — `aplicarSePendente`, `registrada` e o laço dos SQL pendentes.
- `services/api/src/auth/guard.ts` — mensagem opcional do 403.
- `services/api/src/campanhas/arquivos.ts` — token `ARQUIVOS_CAMPANHA` e o tipo `PortasArquivo`.
- `services/api/src/campanhas/minio.ts` — Put e Delete no balde fixo `fotos`, sob `campanha/`.
- `services/api/src/app.module.ts` — provê `arquivos`.
- `services/api/src/main.ts` — passa `minioDaCampanha()`.
- `services/api/src/campanhas/campanha.guard.ts` — sessão antes do upload.
- `services/api/src/campanhas/campanhas.controller.ts` — POST e GET.
- `services/api/src/campanhas/campanhas.service.ts` — contrato, validação, ordem e transação.
- `services/api/src/campanhas/imagem.filter.ts` — resposta `{ mensagem }` para o erro do interceptor.
- `services/api/package.json` — `@aws-sdk/client-s3`.
- `packages/api-client/src/campanhas.ts` e `index.ts` — cliente.
- `apps/gestao/app/aviso.tsx` — toast no canto inferior esquerdo.
- `apps/gestao/app/layout.tsx` — monta o aviso.
- `apps/gestao/app/cadastros/profissionais/sessao.ts` — redirect do login pelas rotas da lista.
- `apps/gestao/app/cadastros/campanhas/page.tsx` — lista.
- `apps/gestao/app/cadastros/campanhas/novo/page.tsx` — formulário.
- `services/api/test/campanhas.test.ts` — casos da API com falso do MinIO.
- `apps/gestao/test/campanhas.test.ts` — lê o fonte da tela e do aviso.

## Migrations & compatibilidade

Há migration: `004_campanha.sql`, só `create table`. Não é destrutiva. Não reescreve linha existente. O `migrar` novo ignora nomes já registrados sem arquivo no branch, então o banco local que já tem `002_profissional_ficha.sql` não é reaplicado nem apagado. `pg_advisory_xact_lock` impede dois boots de aplicarem o mesmo arquivo, inclusive o `001`. Risco: o boot chama `migrar`; um SQL inválido impede a API de subir. Não há janela de dado antigo: a tabela nasce vazia.

**Pré-requisito de ambiente.** O banco precisa ter `schema_migracao`, `usuario` e `auditoria`. O `main` não tem SQL que os crie — `001_cadastro_acesso.sql` está na branch da #24, em `services/api/migrations/`, com o migrador próprio dela (`src/db/migrar.ts`). O banco local desta sessão já os tem, e é nele que a verificação pós-deploy roda. A PR deste card cita a #24 como condição de release: sem ela, um banco novo não sobe, e o card não está entregue em ambiente.

**O que a #39 já trouxe.** Três pontos:

1. **Páginas.** `cadastros/campanhas/*` já está no `main` como stub; esta spec substitui o conteúdo dos dois arquivos e o `shell-administracao` continua em volta. Não há link novo: o menu já aponta para a rota.
2. **`migrate.ts` e migrations.** O `main` já tem `registrada`, `aplicarArquivo`, `VERSAO_FICHA`, `caminhoDaFicha` e o `002_profissional_ficha.sql`. `registrada` mantém nome e forma e ganha `export`; `aplicarArquivo` é substituído por `aplicarSePendente`, que faz o mesmo mais a trava e a rechecagem, e o call site do `002` passa a ser o laço. `VERSAO_FICHA` e `caminhoDaFicha` saem. O `003_profissional_foto.sql` da spec da #39 entra pelo laço sem código novo; esta spec usa `004_campanha.sql` para não disputar o `003`.
3. **Arquivos.** A spec da #39 descreve `services/api/src/arquivos/portas.ts` (token `todasaude.arquivos`) e `services/api/src/arquivos/minio.ts` com URL pré-assinada, e declara `multer`, `@types/multer` e `@aws-sdk/s3-request-presigner` em `services/api/package.json`; nada disso está no `main` ainda. Este card **não** toca `arquivos/`: o adaptador dele é `services/api/src/campanhas/{arquivos,minio}.ts`, com token `ARQUIVOS_CAMPANHA`, e o `package.json` só ganha `@aws-sdk/client-s3`. Quando os dois adaptadores coexistiram, unificar é trabalho posterior.

## Rollback

Parar a API. Reverter o código deste card. No banco, na mesma transação: `drop table if exists campanha;` e `delete from schema_migracao where nome = '004_campanha.sql';`. No MinIO, remover o prefixo do card: `mc rm --recursive --force local/fotos/campanha/`, executado por quem autoriza o rollback — depois do drop, esses objetos ficam sem dono e guardam o EXIF original, então não sobrevivem ao rollback. Não dropar o balde `fotos` e não apagar `planos-de-parto/` nem `anexos/`. Subir de novo este binário depois do delete recria a tabela vazia, porque o boot chama `migrar` e lê `004_campanha.sql` como pendente; subir com o registro em `schema_migracao` e sem a tabela deixa `/campanhas` quebrado.

## Verificação pós-deploy

Obrigatória, porque grava dado novo. Roda no ambiente local com a API no ar, o MinIO do compose e um token `gestao`.

- Um POST sem imagem e sem exibir na web responde 201; `select imagem_chave, exibir_na_web from campanha where id = '<id>'` devolve chave nula e `false`; o GET `/campanhas` traz o título, as datas como `YYYY-MM-DD`, `temImagem: false`, e não traz `imagem_chave`.
- Um POST com JPEG de até 5000000 bytes e exibir na web `true` responde 201; a coluna `imagem_chave` começa com `campanha/<id>/`; o objeto existe no balde `fotos` e o `Content-Type` dele é `image/jpeg`.
- Um POST de 5000001 bytes responde 400 `{ "mensagem": "A imagem aceita no máximo 5 MB." }` e a contagem de linhas não sobe. Sem token e com o mesmo arquivo, responde 401 `{ "mensagem": "Sessão inválida." }` e o MinIO não recebe objeto.
- Um POST com exibir na web `true` e sem arquivo responde 400 `Para exibir na web, a imagem do folder é obrigatória.`
- `GET /campanhas` sem token responde 401, e com token de outro papel responde 403 `Sem permissão para cadastrar campanha.`
- O boot aplica `004_campanha.sql` uma vez: a primeira subida grava a linha em `schema_migracao`; a segunda não reaplica e a API sobe. Em banco vazio com a #24 já aplicada, o boot também sobe e `\dt` mostra `campanha` ao lado de `usuario`, `auditoria` e `schema_migracao`.

No navegador, em `/cadastros/campanhas/novo` com sessão de `gestao`: salvar uma campanha válida e ver o toast `Campanha salva com sucesso.` já na lista, com a linha nova; dar dois cliques rápidos em salvar e ver uma linha só; salvar com fim anterior ao início e ver o toast com `A data de fim tem que ser depois da data de início.` e o botão voltando a aceitar clique; salvar com a sessão expirada e conferir que o toast mostra `Sessão inválida.` e os campos continuam preenchidos.

No navegador, sem sessão: abrir `/cadastros/campanhas`, entrar no Keycloak e voltar para `/cadastros/campanhas`; abrir `/cadastros/profissionais`, entrar e voltar para `/cadastros/profissionais` (sem regressão); abrir `/cadastros/profissionais/<id>` de uma ficha, entrar e voltar para a mesma ficha. Sem esta checagem o card não está provado em ambiente.

## Plano de testes

Comando da API, a partir de `toda-saude-municipal-ia/`:

`node --experimental-strip-types --test services/api/test/campanhas.test.ts`

O falso de `PortasArquivo` guarda bytes por chave e registra `guardar` e `apagar`. Nenhum teste espera o MinIO real. O teste chama `migrar` no pool local, como `profissionais.test.ts:41-67`, anota os ids que inseriu e no fim apaga só `auditoria` com `ficha = 'campanha' and ficha_id = any($1)` e as linhas de `campanha` desses ids. Nunca `delete ... where ficha = 'campanha'` sem os ids. Os casos:

- `salva sem imagem e a lista mostra o título` — critério 1, lado da API. `guardar` não é chamado. `imagem_chave` no banco é nula. O GET traz título, subtítulo, `inicio` e `fim` em `YYYY-MM-DD`, descrição, `exibirNaWeb: false` e `temImagem: false`, e não traz `imagem_chave`.
- `exibir na web sem imagem não grava` — critério 2. 400 `Para exibir na web, a imagem do folder é obrigatória.`
- `campo de texto vazio não grava` — critério 2. Título vazio dá `Preencha Título.` e descrição vazia dá `Preencha Descrição.`
- `texto longo recusa` — título de 121 caracteres dá `Título aceita no máximo 120 caracteres.` e subtítulo de 161 dá `Subtítulo aceita no máximo 160 caracteres.` Exercitado no `safeParse` do contrato, sem HTTP.
- `fim no mesmo dia recusa` e `fim anterior recusa` — 400 `A data de fim tem que ser depois da data de início.` Início no passado com fim posterior salva.
- `data vazia e data inválida nomeiam o campo` — início vazio dá `Preencha Início.`, fim vazio dá `Preencha Fim.`, `2026-02-30` no início dá `Início inválido.`, `30/02/2026` no fim dá `Fim inválido.`
- `exibir na web ausente recusa` — 400 `Informe se a campanha aparece na web.`
- `imagem grande demais recusa` — 5000001 bytes: 400 `A imagem aceita no máximo 5 MB.` O bucket não é chamado.
- `imagem que não é imagem recusa` — 0 bytes, assinatura GIF (`47 49 46 38`) e um PNG truncado em 4 bytes: 400 `A imagem tem que ser JPEG, PNG ou WebP.`
- `imagem válida grava a chave do tipo detectado` — JPEG, PNG e WebP válidos, com 1 byte depois da assinatura, salvam. JPEG de 5000000 bytes salva. A chave guardada no falso começa com `campanha/<id>/` e a extensão é a do tipo detectado, mesmo quando o `mimetype` declarado é outro.
- `imagem com exibir desmarcado grava` — `guardar` é chamado, `exibir_na_web` é false e o GET traz `temImagem: true`.
- `minio fora não grava` — `guardar` lança. 503 `Não foi possível guardar a imagem.` Sem linha.
- `commit falho apaga o objeto` — o insert falha, `apagar` recebe a mesma chave, 503 `Não foi possível cadastrar a campanha.` Sem linha. Se `apagar` também lança, a resposta é a mesma.
- `outro papel não cadastra` e `outro papel não lista` — 403 `Sem permissão para cadastrar campanha.` `guardar` não é chamado.
- `sem token não cadastra` e `sem token não lista` — 401 `Sessão inválida.`
- `auditoria nasce na mesma transação` — há uma linha `ficha = 'campanha'` e `acao = 'criar'` com o `ficha_id` do teste. No caso de commit falho, não há linha de auditoria.
- `migrar duas vezes não reaplica o 001` — chama `migrar` no pool já migrado e confere que `schema_migracao` continua com uma linha por nome e que `cbo` e `profissional` não ganharam nem perderam linha. É o caminho que impede a API de subir se a trava ou a rechecagem errarem.
- `adaptador recusa chave fora de campanha/` — `guardar({ chave: "planos-de-parto/x.pdf" })` e `apagar({ chave: "anexos/x.pdf" })` lançam `Error`, sem chamar o S3; `guardar({ chave: "campanha/<uuid>/a.jpg" })` chama. Prova a trava que substitui o balde como parâmetro.

Três casos precisam de servidor Nest de verdade, e são os únicos: `sem token e com 5000001 bytes responde 401` com corpo `{ "mensagem": "Sessão inválida." }` (o guard roda antes do interceptor); `5000001 bytes com token responde 400` com corpo `{ "mensagem": "A imagem aceita no máximo 5 MB." }` (o filtro); e `campo de arquivo com nome errado responde 400` com corpo `{ "mensagem": "Não foi possível ler o formulário." }`. O servidor sobe com o falso de `PortasArquivo` e o pool local, em porta livre. O corpo é conferido em todos, não só o status.

Comando da tela:

`node --experimental-strip-types --test apps/gestao/test/campanhas.test.ts`

O arquivo começa com `// @ts-nocheck`, como os quatro testes de `apps/gestao/test/`, e lê o fonte. Critério 1: o novo contém `mostrarAviso("Campanha salva com sucesso.")` e `router.push("/cadastros/campanhas")`, e não contém `window.location.assign`. O aviso contém `left: 16`, `bottom: 16` e `5000`. Critério 3: o botão mostra `Salvar campanha`, usa `disabled={gravando}`, e `gravando` fica verdadeiro antes do `await`. A lista contém `Nenhuma campanha cadastrada.`, `Nova campanha`, `Folder` e `Exibir na web`, usa `split("-").reverse().join("/")` e não imprime `YYYY-MM-DD` cru. O formulário contém `até 5 MB`. Critério 4: `apps/gestao/app/cadastros/profissionais/sessao.ts` contém `/^\/cadastros\/profissionais(\/|$)/` e `/^\/cadastros\/campanhas(\/|$)/`, não contém `const REDIRECT`, e as duas ocorrências de `redirect_uri` usam `redirectAtual()`.

`pnpm --filter @todasaude/gestao exec tsc --noEmit` fica verde. O cliente e o contrato novos não têm `tsconfig`; quem os compila é a gestão e a API.

## Technical Decisions

- Validação no contrato zod de `packages/contracts`, com o helper `texto` do profissional, e não à mão no serviço. Descartado: `if` de trim e regex dentro do `campanhas.service.ts`, que repetiria o contrato e perderia a mensagem por campo.
- Guard no POST, além do `exigirGestao` do serviço. O interceptor do multer roda antes do handler, então sem guard um anônimo faria a API bufferizar 5 MB antes de receber 401. O serviço mantém a checagem para quem o chama direto (os testes), e a listagem chama a mesma função. Custo aceito: duas verificação de token por POST, operação rara. Descartado: só o guard (quebra o padrão dos testes do profissional) e só o `chamar` (upload antes da sessão).
- Filtro que responde ele mesmo, sem herdar `BaseExceptionFilter` e sem relançar. Relançar dentro do filtro sai do tratamento do Nest e derruba o corpo `{ mensagem }` do 401, do 403 e do 503. Descartado: `throw erro` no filtro, e `@Catch(PayloadTooLargeException, BadRequestException)`, que ainda precisaria distinguir o corpo.
- MinIO, não o banco. Balde `fotos` já existente, chave `campanha/{id}/`, sem repetir o nome do balde dentro da chave. Descartado: balde novo `campanhas`, bytes na coluna, e a chave `fotos/campanha/...`, que vira `fotos/fotos/campanha` no MinIO.
- O adaptador não recebe balde e recusa chave fora de `campanha/`. A credencial é a root do compose, então o código limita o que ela alcança. Descartado: `bucket` como parâmetro (um erro de chamada alcançaria `planos-de-parto` e `anexos`).
- O adaptador fica em `campanhas/`, não em `arquivos/`, porque a `feat/39` já reservou `arquivos/portas.ts` e `arquivos/minio.ts` com outro contrato (token `todasaude.arquivos`, URL pré-assinada). Descartado: criar `arquivos/` aqui e reescrever a spec da `feat/39` no merge, e compartilhar um adaptador com prefixo por construtor antes de o outro lado existir em código.
- `@aws-sdk/client-s3` com `forcePathStyle`, e não o cliente `minio`: o endereço e as credenciais já são os do S3 no compose.
- O tipo da imagem vem dos bytes, não do `mimetype` do cliente, e o mesmo detectado vira `ext` e `ContentType`. Descartado: confiar no `mimetype`, que aceita qualquer conteúdo rotulado como imagem.
- Mensagens separadas para tamanho e formato, com a legenda `JPEG, PNG ou WebP, até 5 MB` no campo: folder de 6 MB é comum, e `Imagem inválida.` não diz o que corrigir. Descartado: uma mensagem só para os dois casos.
- 5 MB quer dizer 5000000 bytes, medidos no interceptor e revalidados no serviço. JPEG, PNG e WebP. Descartado: teto de 2000000 da foto de profissional.
- O interceptor limita tamanho, número de arquivos, de campos e de partes, e o filtro devolve esse erro no corpo `{ mensagem }`. Descartado: só `ParseFilePipe`, que deixa o upload sem teto de memória e sem teto de campos.
- Fim estritamente depois do início. O mesmo dia recusa. Data no passado permanece válida.
- Toast no canto inferior esquerdo, 5 segundos, continua na lista porque o layout não desmonta. Descartado: aviso só na ficha, espera antes de navegar, e `window.location.assign`.
- O toast é um módulo de ouvintes em `app/aviso.tsx`, não Context: o layout é server component e não pode hospedar provider sem virar client.
- Auditoria no mesmo `client` da campanha, antes do `commit`. A criação de profissional no `main` grava a auditoria depois (`criar.ts:143-148`); aqui isso foi descartado.
- A lista devolve `temImagem`, não a chave: a pessoa vê se o folder entrou, e a URL da imagem continua para o card da página pública.
- Sem URL da imagem. A página pública fica para outro card, e o balde `fotos` nunca ganha leitura anônima: a exibição pública virá por URL pré-assinada ou por um balde só de conteúdo público.
- `exigirGestao` ganha mensagem opcional para não trocar o 403 do profissional.
- O redirect do login passa a sair do caminho atual, **restrito a uma lista de rotas** (`/cadastros/profissionais*` e `/cadastros/campanhas*`), porque a lista e a ficha de campanha ficariam inalcançáveis depois do login: a sessão volta para `sessao.ts:3`, que é fixo. A lista, e não `qualquer caminho`, porque o realm de produção vai ser apertado para URIs exatas (dívida 4) e as duas pontas precisam concordar. Descartado: mandar `redirect_uri` como parâmetro de `entrar()` (muda a assinatura usada pelo profissional), trocar o `code` em qualquer rota (amplia onde o login conclui sem ganho) e registrar uma segunda URI no realm.
- O 403 da lista usa `Sem permissão para cadastrar campanha.`, a mesma mensagem do POST. Descartado: `Sem permissão para acessar campanhas.`, que criaria uma segunda mensagem sem mudar o que a pessoa faz; é a mesma escolha da tela de profissional, que responde `Sem permissão para cadastrar profissional.` em todas as rotas dela.
- O caminho `apps/gestao/app/cadastros/campanhas/*` é o mesmo da `feat/39`, que hoje tem stub. O merge resolve a favor desta tela e mantém o `shell-administracao` da `feat/39`. Descartado: empilhar este card na `feat/39`, que ainda não está implementada.
- O link `Campanhas` na home é a entrada desta tela até o menu da `feat/39` entrar, e some no merge. Descartado: esperar a `feat/39` (a tela ficaria inalcançável) e editar o `shell-administracao` (que não está no `main`).
- A leitura de erro do cliente é copiada em `campanhas.ts` em vez de refatorar `profissionais.ts`: o `pedir` de lá força JSON e o card não pode arriscar a tela de profissionais.
- Limitação aceita: só o primeiro erro do contrato aparece, um por salvamento.
- Limitação aceita: no 401 a tela só esquece o token e mostra `Sessão inválida.`; os campos ficam, mas o próximo clique recebe 401 de novo, porque `useSessao` só chama `entrar()` no mount (`acesso.ts:19-27`). Recarregar a página recomeça o login e perde o digitado. Descartado: chamar `entrar()` no 401, que levaria ao Keycloak e perderia o formulário na hora; a tela de profissional faz o mesmo que esta spec.

**Dívidas registradas, fora deste card** (no cofre, com `lembrar`). As quatro primeiras viram cards na Triagem antes do merge da PR, e a PR cita os números — dívida sem card não tem dono:

1. A API usa as credenciais root do MinIO (`services/api/docker-compose.yml:33-35`), que alcançam `fotos`, `planos-de-parto` e `anexos`. O adapter deste card limita o caminho, não o alcance da credencial. O usuário de serviço com `PutObject` e `DeleteObject` só em `fotos/campanha/*` é card de infraestrutura.
2. Objetos `campanha/{id}/` sem linha correspondente ficam no balde quando o processo cai entre o `guardar` e o `commit`, ou quando o `apagar` falha. Falta uma varredura ou uma lifecycle rule no prefixo `campanha/`.
3. A imagem vai para o balde como chegou, com EXIF e com qualquer conteúdo depois da assinatura. O card da página pública precisa reencodar ou limpar o EXIF antes de publicar, servir com `Content-Disposition` e `X-Content-Type-Options: nosniff`, ou copiar para o balde público só depois de reprocessar.
4. O realm aceita `http://localhost:3013/*`. Em produção, as URIs de redirect precisam ser as mesmas que `ENTRADAS` aceita em `sessao.ts`: `http://<host>/cadastros/profissionais`, `http://<host>/cadastros/profissionais/*`, `http://<host>/cadastros/campanhas` e `http://<host>/cadastros/campanhas/*`. O curinga de host e o curinga de caminho não ficam.
5. A #24 é pré-requisito de ambiente: sem `001_cadastro_acesso.sql`, nenhum banco novo sobe com este card.

## Coding Standards

TypeScript no estilo dos arquivos da `main`. Mensagem de erro em português, no corpo `{ mensagem }`, via `ErroHttp`, o `chamar` do controller, o guard e o filtro. Não criar rota de edição, não devolver a chave do objeto, não criar balde, não instalar biblioteca de toast nem o presigner. Não editar `profissionais.ts` do cliente. Não implementar em cima da árvore da `feat/39`. O implementador não acrescenta campo, rota nem papel que esta spec não nomeia.

## Pareceres do painel

Quatro rodadas, três papéis cada conforme `config-efetiva.cjs painel` deste workspace, todos `claude` e com estado `ok`.

Rodada 1 — `spec-feature-bdadf2245683-20261214T215728`:

| Papel | Achado | Onde foi |
|---|---|---|
| produto | `pm-1` tela sem caminho de entrada | aplicado: link `Campanhas` em `app/page.tsx` e regra de merge |
| produto | `pm-2` API não sobe em banco vazio | aplicado: pré-requisito de ambiente explícito, #24 como condição de release |
| produto | `pm-3` critérios de tela só por leitura do fonte | aplicado: roteiro de navegador na verificação pós-deploy |
| produto | `pm-4` só o primeiro erro | não aplicado: limitação aceita e registrada |
| produto | `pm-5` lista sem indicar folder | aplicado: `temImagem` e coluna Folder |
| produto | `pm-6` data ISO na tela | aplicado: `DD/MM/AAAA` na lista |
| arquiteto | `arq-1` upload antes da autenticação | aplicado: `CampanhaGuard` no POST e teste HTTP de 401 com arquivo |
| arquiteto | `arq-2` conflito do `migrate.ts` com a `feat/39` | aplicado: `aplicarSePendente`, migration nova, regra de merge escrita |
| arquiteto | `arq-3` dois boots sem trava | aplicado: `pg_advisory_xact_lock`, agora também no bloco do 001 |
| arquiteto | `arq-4` chave repete o nome do balde | aplicado: `campanha/{id}/{uuid}.{ext}` |
| seguranca | `seg-1` credencial root do MinIO na API | não aplicado: dívida 1, e o adapter passou a fixar balde e prefixo |
| seguranca | `seg-2` teste apagava auditoria alheia | aplicado: delete por `ficha_id` dos ids do teste |
| seguranca | `seg-3` folder público no balde de dado pessoal | aplicado: `fotos` nunca ganha leitura anônima |
| seguranca | `seg-4` tipo vindo do cliente | aplicado: tipo pelos bytes, `ext` e `ContentType` do detectado |
| seguranca | `seg-5` só o tamanho limitado no interceptor | aplicado: `files`, `fields`, `fieldSize` e `parts` |

Rodada 2 — `spec-feature-439a578eb7b1-20261214T215948`:

| Papel | Achado | Onde foi |
|---|---|---|
| produto | `pm-1` data vazia ou errada não diz o campo | aplicado: `Preencha Início.`/`Preencha Fim.` e `Início inválido.`/`Fim inválido.` |
| produto | `pm-2` imagem grande e formato errado com a mesma mensagem | aplicado: `A imagem aceita no máximo 5 MB.` e `A imagem tem que ser JPEG, PNG ou WebP.`, mais a legenda do campo |
| produto | `pm-3` critério 2 citava só o Título | aplicado: regra geral e os três limites no critério 2 |
| produto | `pm-4` entrega só útil depois da #24 | aplicado: #24 como condição de release na seção de migrations e na PR |
| arquiteto | `arq-1` filtro `@Catch()` que relança tira o erro do Nest | aplicado: filtro responde pelo `adapter` nos quatro casos, sem herdar e sem relançar; testes conferem o corpo |
| arquiteto | `arq-2` `aplicarArquivo` divergente da `feat/39` | aplicado: helper único `aplicarSePendente` com trava, regra de merge explícita, trava também no 001 |
| arquiteto | `arq-3` token verificado duas vezes | não aplicado: aceito e justificado (operação rara; o serviço precisa valer para chamada direta) |
| arquiteto | `arq-4` objetos órfãos no balde | não aplicado neste card: dívida 2, com o prefixo que permite cruzar com a tabela |
| seguranca | `seg-1` controle de acesso do GET implícito | aplicado: `listarCampanhas` chama `exigirGestao`, com testes de 401 e 403 no GET |
| seguranca | `seg-2` adaptador aceita qualquer balde com credencial root | aplicado: balde fixo `fotos` e só chave sob `campanha/`; a credencial fica na dívida 1 |
| seguranca | `seg-3` code trocado em qualquer rota com redirect curinga | parcial: o verificador do PKCE continua exigido; o realm de produção fica na dívida 4 |
| seguranca | `seg-4` EXIF e conteúdo depois da assinatura | não aplicado neste card: dívida 3, requisito do card da página pública |

Rodada 3 — `spec-feature-86a0fa02abf0-20261214T220237`:

| Papel | Achado | Onde foi |
|---|---|---|
| produto | `pm-1` mensagem de data com gênero errado | aplicado: `Início inválido.`/`Fim inválido.` no contrato, no critério 2 e no teste |
| produto | `pm-2` mudança do login sem critério nem teste | aplicado: critério 4, teste de leitura de `sessao.ts` e roteiro de login nas três rotas |
| produto | `pm-3` 403 da lista fala em "cadastrar" | não aplicado: a tela é de cadastro e a de profissional usa a mesma forma em todas as rotas; registrado em `## Technical Decisions` |
| produto | `pm-4` reescrita do `migrar` vai além do card | parcial: o laço e a trava ficam, com o teste `migrar duas vezes não reaplica o 001` e a checagem de boot na verificação |
| produto | `pm-5` formulário pode perder o digitado no 401 | aplicado: os campos não são limpos e não há navegação no 401 |
| arquiteto | `arq-1` adaptador e migration em conflito com a `feat/39` | aplicado: adaptador em `campanhas/{arquivos,minio}.ts` com token `ARQUIVOS_CAMPANHA`, migration `004_campanha.sql`, conflito de merge descrito ponto a ponto |
| arquiteto | `arq-2` migration da #24 em outro diretório | aplicado: `migrations/` e `migrar.ts` declarados como da #24, `schema_migracao` não é criada aqui, boot em banco vazio entra na verificação |
| arquiteto | `arq-3` dívidas sem dono | aplicado: as dívidas 1–4 viram cards na Triagem antes do merge, e a PR cita os números |
| seguranca | `seg-1` rollback deixa imagens sem dono | aplicado: `mc rm --recursive --force local/fotos/campanha/` no rollback |
| seguranca | `seg-2` `code` trocado em qualquer rota | aplicado: lista explícita de rotas de entrada, a mesma que a dívida 4 leva ao realm |

Rodada 4 — `spec-feature-37594d030cfb-20261214T220658`:

| Papel | Achado | Onde foi |
|---|---|---|
| produto | `pm-1` no 401 o digitado se perde | parcial: os campos ficam e não há navegação; o reload perde, e isso está em `## Technical Decisions` como limitação aceita |
| produto | `pm-2` só útil depois da #24 | não aplicado: já é pré-requisito de ambiente e condição de release escrita |
| produto | `pm-3` reescrita do `migrar` vai além do pedido | não aplicado: aceito com teste de idempotência e checagem de boot na verificação |
| produto | `pm-4` cards de dívida e histórico do painel são cerimônia | não aplicado: é o rastro que a esteira exige, e sem segundo humano o painel é o contrapeso |
| arquiteto | `arq-1` a dívida 4 não cobre as rotas de `ENTRADAS` | aplicado: as quatro URIs exatas, incluindo `/*` de ficha e de campanha |
| arquiteto | `arq-2` `registrada` não é exportada na `feat/39` | aplicado: medido em `migrate.ts:54` da branch; o texto agora diz que a desta spec é que ganha `export` |
| arquiteto | `arq-3` filtro devolve 500 para `HttpException` sem `mensagem` | aplicado: caso 4 preserva status e corpo originais |
| arquiteto | `arq-4` folder público no balde de dado pessoal | não aplicado neste card: dívida 3 |
| seguranca | `seg-1` sem teste para a trava de balde e prefixo | aplicado: caso `adaptador recusa chave fora de campanha/` |
| seguranca | `seg-2` lista de rotas não sobrevive ao merge com a `feat/39` | não aplicado: `git diff --stat origin/main origin/feat/39-crud-profissional -- apps/gestao/app/cadastros/profissionais/sessao.ts` é vazio; a branch não toca o arquivo |
| seguranca | `seg-3` filtro grava o erro bruto no log | aplicado: `Logger.error` recebe só `name: message` |

A spec foi editada depois da rodada 4 para aplicar os achados acima; a classificação foi repetida com o sha novo e nenhum achado `alta` ficou aberto, então o laço fechou aqui.

## Emenda 2026-12-14 — base `b26ac70`

A `main` recebeu as #39 e #1 depois do planejamento. Nenhuma decisão de produto, contrato ou migration mudou; o que mudou foi o ponto de partida:

- base `cbdc573` → `b26ac70`, com as premissas remedidas acima;
- a `### Migração` descreve a troca sobre o `migrate.ts` que já está no `main` (`registrada`, `aplicarArquivo`, `VERSAO_FICHA`, `caminhoDaFicha`), e o `002_profissional_ficha.sql` entra pelo laço;
- a `### Tela` deixa de criar as duas rotas e o link na home: elas já existem como stub e o menu já aponta para elas, e a spec substitui o conteúdo;
- a contagem de testes de tela cai de quatro para dois;
- o `## File Change Summary` perde `apps/gestao/app/page.tsx`.

As dívidas 1–5 continuam como estavam; a #24 segue como pré-requisito de ambiente, porque o `main` não tem `migrations/`.

## Emenda 2026-12-15 — achados do painel de entrega

- O test plan passa a incluir um quarto caso HTTP, `POST multipart válido responde 201 e guarda a imagem` (fechado em `codigo-07a3a208492f-20261215T130531/revisor-3`): com as três recusas já cobertas, faltava provar o caminho de sucesso pelo handler.
- A `### Migração` passa a valer sem bloco próprio para o `002_profissional_ficha.sql`: `VERSAO_FICHA` e `caminhoDaFicha` saem, o `002` e o `004` entram pelo laço em ordem de nome e `registrada` é usada no teste de migração (fechado em `codigo-07a3a208492f-20261215T130531/revisor-7` e `arquiteto-6`).
- Depois do merge da `main`, a #24 (`001_cadastro_acesso.sql` e `migrar.ts`) já está no repositório. O `migrate.ts` aplica o `001_cadastro_acesso.sql` pelo seu caminho próprio antes do CBO, e a dívida 5 (pré-requisito de ambiente) deixa de existir: `schema_migracao` é criada pelo próprio migrador e um banco novo sobe.
- `exigirGestao` recusa conta com `situacao = 'bloqueado'` respondendo 403 `Esta conta está inativa.` antes de resolver a permissão; como a checagem fica em `garantirAdministrador`, a regra vale também para as rotas de profissional e para `/eu`, cobertas por teste com usuário bloqueado (fechado em `codigo-b6f2cc4d72a2-20261215T132515/revisor-4` e `arquiteto-6`).
