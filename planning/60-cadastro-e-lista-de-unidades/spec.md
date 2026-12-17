# Cadastro e lista de unidades — Spec

## References
- Card: [#60](https://github.com/edi2117/toda-saude/issues/60) — repo `edi2117/toda-saude`
- PRD: não há

## Execution
- Repo: `edi2117/toda-saude` (working dir `toda-saude-municipal-ia/` no workspace)
- Base branch: `dev`
- Feature branch: `feat/60-cadastro-e-lista-de-unidades`

## Requisitos & critérios de aceite
Os critérios do card #60, na forma verificável Dado/Quando/Então:

1. **Criar unidade com obrigatórios preenchidos**
   - Dado um gestor autenticado na tela de nova unidade
   - Quando preenche nome, endereço, telefone, e-mail e horário de funcionamento e deixa responsável e foto em branco
   - Então a API grava a unidade, a lista mostra a unidade com esses campos, e responsável e foto aparecem em branco

2. **Criar unidade com foto opcional**
   - Dado um gestor na tela de nova unidade
   - Quando anexa uma imagem JPEG/PNG/WebP de até 5 MB e salva
   - Então a foto é guardada no MinIO (balde `fotos`, prefixo `unidade/`), a coluna `foto_chave` fica preenchida, a lista mostra a miniatura e a rota `GET /v1/unidades/:id/foto` devolve a imagem

3. **Editar unidade**
   - Dado uma unidade cadastrada
   - Quando um gestor edita responsável, foto ou qualquer outro campo e salva
   - Então a lista mostra o novo dado e a auditoria grava o campo alterado com anterior e novo

4. **Recusa de papel sem permissão**
   - Dado um usuário com papel diferente de `gestao`
   - Quando tenta criar ou editar uma unidade
   - Então a API responde 403 e não grava nada

5. **E-mail único (obrigatório)**
   - Dado uma unidade com e-mail `x@exemplo.com`
   - Quando outro cadastro tenta usar o mesmo e-mail
   - Então a API recusa com 409

6. **Nome não é único**
   - Duas unidades podem ter o mesmo nome

7. **Busca e paginação na lista**
   - Dado unidades cadastradas
   - Quando o gestor busca por nome na lista
   - Então a lista filtra por nome (insensível a acentos) e pagina de 20 em 20 no cliente

## Premissas medidas
- Não existe tabela `unidade` nem rotas de unidade — unidade hoje é texto no profissional (`services/api/db/001_profissional.sql:17`, `services/api/src/profissionais/profissionais.service.ts:18`; stubs de tela em `apps/gestao/app/cadastros/unidades/page.tsx` e `.../novo/page.tsx`, commit `4f62c75`). Verificado nesta sessão.
- Última migration aplicada é `005_conta_autenticacao.sql` (`services/api/db/`); a nova migration seria `services/api/db/006_unidades.sql`. Verificado nesta sessão (listagem do diretório).
- A migração roda no startup da API (`services/api/src/main.ts` chama `migrar(pool)`). Verificado nesta sessão.
- O banco local aceita conexão em `postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude` (`services/api/src/db/pool.ts`). Verificado nesta sessão contra o ambiente dev (`docker exec` e `curl localhost:4010/health` retornaram 200).
- O MinIO local expõe balde `fotos` com prefixo `campanha/` já usado (`services/api/src/campanhas/minio.ts`); reutilizo o mesmo padrão com prefixo `unidade/`. Verificado nesta sessão (`docker exec todasaude-minio` lista o balde `fotos`).
- Apenas o papel `gestao` pode criar/editar/listar (reuso `exigirGestao` em `services/api/src/auth/guard.ts:11` e recusa 403 em `:30-32`). Verificado nesta sessão (leitura do código).
- Não há segundo humano declarado (`CLAUDE.md:31`) e não há CI de typecheck (`CLAUDE.md:30`).

## Technical Overview
Nova entidade `unidade` no PostgreSQL, API REST NestJS sob `/v1/unidades`, contrato Zod em `packages/contracts`, cliente em `packages/api-client`, telas Next.js na gestão (`/cadastros/unidades`, `/cadastros/unidades/novo`, `/cadastros/unidades/[id]`), rota de foto `GET /v1/unidades/:id/foto` que streama do MinIO. Permissão só `gestao` via `exigirGestao`. Auditoria em criar e editar. Migration `006_unidades.sql` não destrutiva. Criar e editar usam `FormData` com campo opcional `imagem` (padrão campanha), listar/obter usam JSON.

## Implementation Details

### Banco e migration
**Arquivo criado:** `services/api/db/006_unidades.sql`
```sql
create table unidade (
  id uuid primary key,
  nome text not null,
  endereco text not null,
  telefone text not null,
  email text not null,
  horario_de_funcionamento text not null,
  responsavel text,
  foto_chave text,
  criado_em timestamptz not null default now(),
  check (char_length(nome) between 1 and 120),
  check (char_length(endereco) between 1 and 200),
  check (char_length(telefone) between 1 and 30),
  check (char_length(email) between 1 and 120),
  check (char_length(horario_de_funcionamento) between 1 and 120),
  check (char_length(responsavel) between 1 and 120),
  unique (email)
);
```
- `email` é NOT NULL e UNIQUE (obrigatório, então vários NULL não se aplicam).
- `nome` não é único (decisão do usuário).
- Não é destrutiva; não mexe em tabelas existentes.
- Ordem: `006_unidades.sql` aplica após `005_conta_autenticacao.sql`, via `migrar()` que lê arquivos `^\d{3}_.*\.sql$` ordenados (`services/api/src/db/migrate.ts`).

### Contrato
**Arquivo criado:** `packages/contracts/src/unidade.ts`
- Reutiliza `texto(rotulo, maximo)` de `packages/contracts/src/profissional.ts`.
- `corpoUnidade = z.object({ nome: texto("Nome", 120), endereco: texto("Endereço", 200), telefone: texto("Telefone", 30), email: z.string().email({ message: "E-mail inválido." }).min(1, "Preencha E-mail.").max(120, "E-mail aceita no máximo 120 caracteres."), horarioDeFuncionamento: texto("Horário de funcionamento", 120), responsavel: z.string().trim().max(120, "Responsável aceita no máximo 120 caracteres.").optional().default(null), removerFoto: z.literal("true").optional().default(null) })`
- tipo `CorpoUnidade = z.infer<typeof corpoUnidade>`
- tipo `Unidade = { id, nome, endereco, telefone, email, horarioDeFuncionamento, responsavel, fotoChave, criadoEm }`

### API (serviço)
**Arquivo criado:** `services/api/src/unidades/unidade.service.ts`
- `type DependenciasUnidade = Dependencias & { arquivos: PortasArquivo }` (reuso `PortasArquivo` de `services/api/src/campanhas/arquivos.ts`).
- `listarUnidades(autorizacao, deps, busca?)`: `exigirGestao`; busca por `nome` com `translate(lower(normalize(...)))` igual a `listarProfissionais`; `order by nome, id`; sem paginação no servidor (paginação de 20 no cliente, padrão profissionais). Retorna `Unidade[]` com `fotoChave`.
- `obterUnidade(autorizacao, id, deps)`: `exigirGestao`; select por id; 404 se não achar.
- `criarUnidade(pedido, deps, esquema)`: `exigirGestao`; `carregarCorpoUnidade(__dirname)` lê `packages/contracts/src/unidade.ts` (padrão `carregarCorpoCampanha`); `safeParse` dos campos de texto do FormData; valida unicidade de e-mail (`select id from unidade where email = $1`); `randomUUID()`; se houver imagem, guarda em `unidade/{id}/{uuid}.{ext}` no balde `fotos` (5 MB, JPEG/PNG/WebP, detecção por magic bytes igual a campanha); `begin`; insert unidade com `foto_chave`; auditoria (`ficha = 'unidade'`, `acao = 'criar'`); commit. Em caso de erro, rollback; se já commitou, devolve a existente ou 503 (padrão `criarCampanha`). Se falhar guardar imagem após commit bem-sucedido do banco, apaga a imagem e responde 503.
- `atualizarUnidade(pedido, deps, esquema)`: `exigirGestao`; `safeParse`; `for update of unidade`; valida unicidade de e-mail excluindo o próprio id; `begin`; se houver nova imagem, guarda e substitui `foto_chave` (apaga a antiga do MinIO depois do commit); se o formulário vier com `removerFoto = "true"`, apaga a imagem antiga e seta `foto_chave = null`; update unidade; auditoria por campo alterado (nome, endereço, telefone, email, horarioDeFuncionamento, responsavel, fotoChave); commit; retorno.

### API (controller)
**Arquivo criado:** `services/api/src/unidades/unidade.controller.ts`
- `@Get("unidades") listar(@Query("q") busca?, @Headers("authorization") autorizacao?)`
- `@Post("unidades") criar(@Body() corpo: unknown, @UploadedFile() imagem?, @Headers("authorization") autorizacao?)` — `@HttpCode(201)`, `@UseInterceptors(FileInterceptor("imagem", { limits: { fileSize: 5_000_000, files: 1, fields: 6, fieldSize: 40_000, parts: 7 } }))`, `@UseGuards(UnidadeGuard)`
- `@Get("unidades/:id") obter(@Param("id") id, @Headers("authorization") autorizacao?)`
- `@Patch("unidades/:id") atualizar(@Param("id") id, @Body() corpo: unknown, @UploadedFile() imagem?, @Headers("authorization") autorizacao?)` — `@UseInterceptors(FileInterceptor("imagem", ...))`, `@UseGuards(UnidadeGuard)`
- `@Get("unidades/:id/foto") foto(@Param("id") id, @Res() res)`: lê `foto_chave`; se não houver → 404; se houver → `arquivos.obter({ chave })` e streama bytes com `Content-Type` do tipo guardado.
- `chamar()` envolve `ErroHttp` → `HttpException` (padrão `CampanhasController`).
- `deps()` retorna `{ pool, portas, arquivos }`.

**Arquivo criado:** `services/api/src/unidades/unidade.guard.ts` — igual a `CampanhaGuard` (`exigirGestao`, 403).
**Arquivo criado:** `services/api/src/unidades/unidade.arquivos.ts` — `ARQUIVOS_UNIDADE = Symbol("arquivos-unidade")`, reexporta `PortasArquivo`.
**Arquivo criado:** `services/api/src/unidades/minio.ts` — `minioDaUnidade()` com balde `fotos`, prefixo `unidade/`, implementa `guardar`, `apagar` e `obter` (`GetObjectCommand`).

### API (app.module)
**Arquivo alterado:** `services/api/src/app.module.ts`
- Importa `UnidadeController`, `ARQUIVOS_UNIDADE`, `minioDaUnidade`.
- Adiciona `UnidadeController` em controllers e `{ provide: ARQUIVOS_UNIDADE, useValue: minioDaUnidade() }` em providers.

### Contrato de arquivos (alteração aditiva)
**Arquivo alterado:** `services/api/src/campanhas/arquivos.ts` — adiciona `obter(entrada: { chave: string }): Promise<{ bytes: Buffer; tipo: string } | null>` a `PortasArquivo`.
**Arquivo alterado:** `services/api/src/campanhas/minio.ts` — implementa `obter` em `minioDaCampanha()` via `GetObjectCommand`. (Aditivo; não quebra campanha.)

### Carregador de esquema (ajuste para unidade)
O serviço `criarUnidade`/`atualizarUnidade` precisa de `carregarCorpoUnidade(diretório)` análogo a `carregarCorpoCampanha(__dirname)` que importa dinamicamente `packages/contracts/src/unidade.ts`. Coloco essa função em `unidade.service.ts` mesma (mesmo padrão de campanha).

### Cliente da API
**Arquivo criado:** `packages/api-client/src/unidades.ts`
- `type Unidade = { id, nome, endereco, telefone, email, horarioDeFuncionamento, responsavel, fotoChave, criadoEm }`
- `listarUnidades(base, token, q?)` → GET `/unidades?q=`
- `criarUnidade(base, token, formulario: FormData)` → POST `/unidades`
- `obterUnidade(base, token, id)` → GET `/unidades/:id`
- `atualizarUnidade(base, token, id, formulario: FormData)` → PATCH `/unidades/:id`
- Exportado em `packages/api-client/src/index.ts`

### Frontend (gestão)
**Arquivo alterado:** `apps/gestao/app/cadastros/unidades/page.tsx` — substitui `TelaEspera` pela lista real (client component): busca `listarUnidades`, tabela com colunas Nome, Endereço, Telefone, E-mail, Horário, Responsável, Foto (miniatura 32x32 se houver, senão célula vazia) + coluna ação com link Editar; busca por nome; paginação 20 no cliente; botão "Nova unidade" → `/cadastros/unidades/novo`; padrão visual igual a `apps/gestao/app/cadastros/profissionais/page.tsx` (Card, Table, busca, paginação). Tailwind utilitário do projeto.
**Arquivo criado:** `apps/gestao/app/cadastros/unidades/novo/page.tsx` — formulário de criação com campos nome, endereço, telefone, e-mail, horário (obrigatórios), responsável e foto (opcionais, input file `image/*` até 5 MB), botão Salvar, validação client-side mínima + mensagens da API. Segue padrão `PaginaNovaCampanha` (grid 2 colunas, `controle`, aviso). Envia `FormData`.
**Arquivo criado:** `apps/gestao/app/cadastros/unidades/[id]/page.tsx` — edição: carrega `obterUnidade`, preenche formulário igual ao de novo, `atualizarUnidade`, aviso de sucesso, botão Excluir foto (remove `foto_chave` e apaga no MinIO). Segue padrão `apps/gestao/app/cadastros/profissionais/[id]/page.tsx`. Envia `FormData` + `removerFoto`.

### Testes
**Arquivo criado:** `services/api/test/unidades.test.ts` — testes de serviço (sem subir servidor Nest, padrão `profissionais.test.ts` para partes puras e `campanhas.test.ts` para integração com pool + portas falsas): criar com obrigatórios, recusa nome vazio/e-mail inválido, recusa e-mail duplicado, permite nome duplicado, edição altera campos e grava auditoria, foto guarda chave e `obter` devolve bytes, 403 para papel não-gestão, listagem e busca por nome.

## File Change Summary
Criados:
- `services/api/db/006_unidades.sql` — tabela `unidade`
- `packages/contracts/src/unidade.ts` — contrato Zod `corpoUnidade`
- `services/api/src/unidades/unidade.service.ts` — serviço (listar, criar, obter, atualizar, auditoria, foto)
- `services/api/src/unidades/unidade.controller.ts` — rotas `/v1/unidades` e `/v1/unidades/:id/foto`
- `services/api/src/unidades/unidade.guard.ts` — guarda `gestao`
- `services/api/src/unidades/unidade.arquivos.ts` — símbolo `ARQUIVOS_UNIDADE`
- `services/api/src/unidades/minio.ts` — adaptador MinIO prefixo `unidade/`
- `packages/api-client/src/unidades.ts` — cliente HTTP da API
- `apps/gestao/app/cadastros/unidades/page.tsx` — lista
- `apps/gestao/app/cadastros/unidades/novo/page.tsx` — cadastro
- `apps/gestao/app/cadastros/unidades/[id]/page.tsx` — edição
- `services/api/test/unidades.test.ts` — testes

Alterados:
- `services/api/src/app.module.ts` — registra `UnidadeController` e `ARQUIVOS_UNIDADE`
- `services/api/src/campanhas/arquivos.ts` — adiciona `obter` a `PortasArquivo`
- `services/api/src/campanhas/minio.ts` — implementa `obter`
- `packages/api-client/src/index.ts` — exporta `unidades.ts`

Removidos: nenhum.

## Migrations & compatibilidade
Migration não destrutiva `006_unidades.sql` (tabela nova, `unique(email)`, checks de tamanho). Aplica no startup via `migrar()` após `005_conta_autenticacao.sql`. Não quebra leituras existentes. Não há expand/contract. Janela de risco: nenhuma (tabela nova, sem dados existentes).

## Rollback
Reverter a migration não é suportado pelo `migrar()` (não há tabela de rollback). Se algo der errado em prod: desligar a API, restaurar o banco do backup pré-deploy e reimplantar a versão anterior. Não há dados de produção de unidade para perder (tabela nova). A migration pode ser reexecutada com segurança (idempotente via `schema_migracao`).

## Verificação pós-deploy
- `curl -s http://localhost:4010/v1/unidades` com token de gestão → 200 e array vazio ou com unidades.
- Criar unidade via `POST /v1/unidades` com obrigatórios preenchidos → 201 e `id` presente.
- `GET /v1/unidades/:id/foto` após anexar foto → 200 com `Content-Type` da imagem.
- `PATCH /v1/unidades/:id` com papel não-gestão → 403.
- Query: `select count(*) as n from unidade where email = 'x@exemplo.com'` → no máximo 1.

## Plano de testes
- Critério 1 e 5 (criar + e-mail único): `services/api/test/unidades.test.ts` → caso "cria unidade com obrigatórios e recusa e-mail duplicado".
- Critério 2 (foto): `services/api/test/unidades.test.ts` → caso "guarda foto e rota /foto devolve a imagem" (portas falsas + `obter`).
- Critério 3 (edição + auditoria): `services/api/test/unidades.test.ts` → caso "edita unidade e grava auditoria".
- Critério 4 (403): `services/api/test/unidades.test.ts` → caso "recusa papel não-gestão".
- Critério 6 (nome não único): `services/api/test/unidades.test.ts` → caso "permite nome duplicado".
- Critério 7 (busca/paginação): `services/api/test/unidades.test.ts` → caso "lista, busca por nome e paginação no cliente" (serviço retorna sem paginação no servidor; frontend coberto por inspeção manual).

## Technical Decisions
- `email` obrigatório e único; `nome` não único (usuário decidiu).
- Endereço como campo único de texto livre (não estruturado como profissional).
- Responsável como texto livre, sem vínculo a profissional (fora do escopo vincular).
- Foto via FormData opcional em criar e editar + rota própria `GET /v1/unidades/:id/foto` streaming do MinIO (não expõe chave nem depende de URL pública do MinIO).
- Paginação de 20 no cliente, igual à lista de profissionais.
- Busca apenas por nome, insensível a acentos (padrão `listarProfissionais`).
- Reuso de `PortasArquivo`, `exigirGestao`, `ErroHttp`, `texto()` do contrato, padrão de transação + auditoria de campanhas/profissionais.
- `obter` adicionado a `PortasArquivo` para servir a foto (aditivo, não quebra campanha).

## Coding Standards
- Seguir o padrão do projeto: Named exports, tipos em arquivos de serviço, `ErroHttp` para erros HTTP, `exigirGestao` para permissão, transação + auditoria em gravações, schema Zod em `packages/contracts`, cliente em `packages/api-client`, frontend Next.js App Router com "use client", Tailwind utilitário (classes existentes), sem componentes novos além do necessário, nada além do especificado.
