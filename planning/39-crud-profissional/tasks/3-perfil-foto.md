❌ Status: Not Started
Onda: 3
Depende de: 2
Toca: `services/api/db/003_profissional_foto.sql`, `services/api/src/db/migrate.ts`, `services/api/src/arquivos/portas.ts`, `services/api/src/arquivos/minio.ts`, `services/api/src/profissionais/foto.ts`, `services/api/src/profissionais/foto-erro.ts`, `services/api/src/profissionais/profissionais.controller.ts`, `services/api/src/profissionais/profissionais.service.ts`, `services/api/src/app.module.ts`, `services/api/src/main.ts`, `services/api/docker-compose.yml`, `services/api/package.json`, `pnpm-lock.yaml`, `packages/api-client/src/profissionais.ts`, `packages/api-client/src/index.ts`, `apps/gestao/app/cadastros/profissionais/formulario.tsx`, `apps/gestao/app/cadastros/profissionais/novo/page.tsx`, `apps/gestao/app/cadastros/profissionais/[id]/page.tsx`, `apps/gestao/app/cadastros/profissionais/page.tsx`, `services/api/test/profissionais.test.ts`
Camada: full

# Task 3: Perfil e foto

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/39-crud-profissional/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: `require.resolve("multer")` fails from `services/api` and `node_modules/.pnpm/@types+multer*` does not exist (pnpm isolado) — hence `multer@2.5.0` + `@types/multer` declared in `services/api/package.json`; `@nestjs/platform-express@11.2.12` already fixes `2.5.0` in the lockfile; the Nest `transformException` converts `MulterError` into `PayloadTooLargeException`/`BadRequestException` before any filter, so `instanceof MulterError` never matches; `aviso.tsx` (`pausarSalvo`) is untracked work of another front and must NOT be imported or committed — the 3000 ms wait is a local `setTimeout` in each page; containers measured in 14 dez 2026: `todasaude-api` published `4010:4010`, `todasaude-minio` `9010:9000` with bucket `fotos`, authentication service `4020`; the API test server (`escutarFicha`, `profissionais.test.ts` linha 982) has no Nest, no interceptor and no `/foto` route, so the interceptor, the filter and the controller's "no file → 400" branch are proven only by the blocking post-deploy checks.

The code lives in the repository of the spec's `## Execution`; run every git command from its root. Work happens on the feature branch named there. Base is `main` (`b26ac70`, tree equal to `51087a9`); do not start from `cbdc573` and do not commit the untracked stack of the other front (`aviso.tsx`, `campo-erro.ts`, `cep.ts`) or the relaxed contract — outside the `## File Change Summary` of the spec.

This is task 3 of 3. Tasks 1 and 2 are already in the codebase (admin shell and menu; full ficha, contract and tests).

Decision of 15 dez 2026: the three pre-existing `apps/gestao` typecheck errors of PR #45 are fixed here — `novo/page.tsx:90` and `[id]/page.tsx:175` (`aoSalvar` receives `void`, the prop wants `boolean | Promise<boolean>`) and the missing `ResumoProfissional` re-export in `packages/api-client/src/index.ts`.

## Scope

Spec sections: criteria 5 and 6 of `## Requisitos & critérios de aceite`, `### Perfil e foto`, `### Rota da foto`, `### Leitura da foto`, `### Bucket`, the `003` paragraph of `## Migrations & compatibilidade`, the task-3 items of `## File Change Summary`, the photo part of `## Verificação pós-deploy`, and `## Plano de testes` except the cases already green from task 2.

In: additive migration `003_profissional_foto.sql` plus `VERSAO_FOTO`/`caminhoDaFoto` in `migrate.ts`; `PortasArquivo` and `minioDeAmbiente` with the S3 SDK and `S3_PUBLIC_ENDPOINT` on the compose; `guardarFotoProfissional` and the `FotoErro` filter exactly as specified (typed `@Catch`, `mensagemDeFoto`); `POST /profissionais/:id/foto` with `FileInterceptor`; `fotoUrl` on get/post/patch and `foto_chave` never in JSON; the profile box at the top of the form (photo, name, birth date, sex, colour; ethnicity stays in Identificação); `seguindo` guard before the POST/PATCH, the three-line password reveal after POST, the 3000 ms local `setTimeout` wait, upload as the second request in create and edit; `enviarFotoProfissional` on the client; the three typecheck fixes above.

Out: everything task 2 already did (ficha civil, 409s, list resumo) and task 1 (admin rename, menu); editing `001` or `002`; importing or committing `aviso.tsx`/`campo-erro.ts`/`cep.ts` or the relaxed contract; a new password screen; a remover/clear photo button; patients, campaigns, protocols or units; a microservice or `foto_chave` in any JSON.

Note: `## Execution` and the Technical Decision of 14 dez put API and UI in this single task (Eddie's cut). Follow that; do not open a fourth task. If it turns out oversized during implementation, `gm-implement` splits it into `3a`/`3b` — the 6–8 ceiling applies to the total.

## Verification

- Command that must pass: `node --experimental-strip-types --test services/api/test/profissionais.test.ts`
- Keep the earlier cases green. Add the cases from `## Plano de testes`: `a terceira migração não duplica`; `grava a foto e a lista não a devolve`; `recusa foto inválida` (including `mensagemDeFoto` of `PayloadTooLargeException` and `BadRequestException` → `Foto inválida.`, of `Error` → `undefined`); `bucket fechado não troca a foto`; `quem não é gestao e quem não existe`.
- Typecheck with zero errors: `node node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/bin/tsc -p apps/gestao --noEmit` — including the three PR #45 errors named in Context.
- Blocking post-deploy, per `## Verificação pós-deploy` (recipe measured: token from the authentication service: `POST http://localhost:4020/v1/sessoes` with login `gestao` / senha `gestao`, field `token`, base `http://127.0.0.1:4010`, recreate `todasaude-api` after `pnpm add` and after the new `S3_PUBLIC_ENDPOINT`): small jpeg upload → 200 with `foto_chave` `fotos/profissional/<id>/…` and `fotoUrl` `X-Amz-Expires=300`; file over 2000000 bytes → 400 `Foto inválida.`; multipart without the `foto` field → 400 `Foto inválida.` — nothing written in the three failures.
- No browser test; visual contract is `prints/profissional-novo.png` and `profissional-editar.png`.
- Acceptance criteria covered: criteria 5 and 6.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #39`.
