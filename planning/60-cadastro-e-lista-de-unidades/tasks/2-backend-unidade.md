❌ Status: Not Started

# Task 2: Backend da unidade (serviço, controller, guard, MinIO)

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/60-cadastro-e-lista-de-unidades/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 2 of 7. Task 1 (migration + contrato) is already in the codebase.

## Scope

Backend REST para `unidade`, seguindo o padrão de `campanhas` e `profissionais`:
- `services/api/src/unidades/unidade.service.ts` — `DependenciasUnidade = Dependencias & { arquivos: PortasArquivo }`; `carregarCorpoUnidade(diretório)` (import dinâmico de `packages/contracts/src/unidade.ts`, padrão `carregarCorpoCampanha`); `listarUnidades(autorizacao, deps, busca?)` — `exigirGestao`, busca por `nome` com `translate(lower(normalize(...)))`, `order by nome, id`, sem paginação no servidor; `obterUnidade(autorizacao, id, deps)` — 404 se não achar; `criarUnidade(pedido, deps, esquema)` — `exigirGestao`, `safeParse`, valida unicidade de e-mail, `randomUUID()`, guarda imagem em `unidade/{id}/{uuid}.{ext}` (balde `fotos`, 5 MB, JPEG/PNG/WebP por magic bytes), `begin`, insert + auditoria (`ficha='unidade'`, `acao='criar'`), commit, rollback/503 padrão campanha; `atualizarUnidade(pedido, deps, esquema)` — `exigirGestao`, `safeParse`, `for update of unidade`, valida e-mail excluindo o próprio id, nova imagem substitui `foto_chave` (apaga antiga depois do commit), `removerFoto === "true"` apaga imagem e seta `foto_chave = null`, auditoria por campo alterado, commit.
- `services/api/src/unidades/unidade.controller.ts` — `GET /unidades` (listar), `POST /unidades` (criar, `@HttpCode(201)`, `FileInterceptor("imagem", { limits: { fileSize: 5_000_000, files: 1, fields: 6, fieldSize: 40_000, parts: 7 } })`, `@UseGuards(UnidadeGuard)`), `GET /unidades/:id` (obter), `PATCH /unidades/:id` (atualizar, `FileInterceptor`, `@UseGuards`), `GET /unidades/:id/foto` — `arquivos.obter({ chave })`, stream bytes com `Content-Type`, 404 se sem foto. `chamar()` envolve `ErroHttp` → `HttpException`.
- `services/api/src/unidades/unidade.guard.ts` — igual a `CampanhaGuard` (`exigirGestao`, 403).
- `services/api/src/unidades/unidade.arquivos.ts` — `ARQUIVOS_UNIDADE = Symbol("arquivos-unidade")`, reexporta `PortasArquivo`.
- `services/api/src/unidades/minio.ts` — `minioDaUnidade()` balde `fotos`, prefixo `unidade/`, `guardar`, `apagar`, `obter` (`GetObjectCommand`).
- `services/api/src/app.module.ts` — importa e registra `UnidadeController` e `{ provide: ARQUIVOS_UNIDADE, useValue: minioDaUnidade() }`.
- `services/api/src/campanhas/arquivos.ts` — adiciona `obter(entrada: { chave: string }): Promise<{ bytes: Buffer; tipo: string } | null>` a `PortasArquivo`.
- `services/api/src/campanhas/minio.ts` — implementa `obter` em `minioDaCampanha()` via `GetObjectCommand` (aditivo, não quebra campanha).

Out of scope: cliente HTTP, frontend, testes.

Depends on: task 1 (contrato `unidade.ts` e tabela `unidade` existentes).

## Verification

- `npx tsc --noEmit -p services/api/tsconfig.json` green (services/api compila, incluindo as alterações em `campanhas/*`).
- `node --input-type=module -e "import('./services/api/src/unidades/minio.ts').then(m=>console.log('minio ok', typeof m.minioDaUnidade))"` — módulo carrega sem erro de sintaxe/types.

## Completion Checklist

- [ ] Todos os arquivos de backend criados/alterados per spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #60` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
