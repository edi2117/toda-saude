❌ Status: Not Started
Onda: 2
Depende de: 1, 2
Toca: `services/api/src/auth/guard.ts`, `services/api/src/app.module.ts`, `services/api/src/campanhas/campanha.guard.ts`, `services/api/src/campanhas/campanhas.controller.ts`, `services/api/src/campanhas/campanhas.service.ts`, `services/api/src/campanhas/imagem.filter.ts`
Camada: back

# Task 4: Endpoints POST e GET de campanha

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/44-cadastrar-campanha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premisses this task leans on, from `## Premissas medidas`: `guard.ts:17,22` answer 401 `Sessão inválida.`, `:30` answers 403 with a fixed message; `criar.ts:56-60` validates with `safeParse` and `issues[0].message`, `:43-48` loads the contract with a dynamic import, `:126` commits and `:143-148` writes the audit row after the commit (this card does the opposite); `profissionais.controller.ts:72-81` is the `chamar` that turns `ErroHttp` into `{ mensagem }`; `pool.ts:8` has no custom type parser, so the SQL must return `to_char(...)`; `multer@2.5.0` accepts exactly 5,000,000 bytes; Nest turns multer's error into `PayloadTooLargeException`/`BadRequestException` with a body that is not `{ mensagem }`; guards run before interceptors.

The code lives in the repository of the spec's `## Execution` (`toda-saude-municipal-ia/`). Run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 4 of 7. Tasks `1` (contract, migration) and `2` (bucket adapter) are already in the code. This wave has only this task: nothing else runs at the same time.

## Scope

Spec section: `### API` (the `exigirGestao` argument, the guard, the controller, the filter rules and the numbered order of `criarCampanha`), plus the migration and transaction rules of `## Migrations & compatibilidade`.

In: the optional 403 message in `auth/guard.ts`; `campanha.guard.ts`; `campanhas.controller.ts` with `@UseGuards` before `@UseInterceptors(FileInterceptor("imagem", …))` and `@UseFilters(ImagemInvalidaFilter)` on POST only; `campanhas.service.ts` with `carregarCorpoCampanha`, the seven ordered steps, the image type detected from bytes, `temImagem` in the response, `to_char` in the select, and the audit row inside the same transaction; `imagem.filter.ts` with the five response rules, never rethrowing and never inheriting `BaseExceptionFilter`; `CampanhasController` included in the `controllers` list of `AppModule.register` (`app.module.ts:14`), beside `ProfissionaisController`.

Out: the screens, the API client, the tests (task 6), the bucket adapter (task 2). Do not touch the `ARQUIVOS_CAMPANHA` provider or `main.ts` (they come from task 2). Do not create `GET /campanhas/:id`, `PATCH` or `DELETE`. Do not return `imagem_chave` or any URL. Do not declare `multer` or `@types/multer`.

## Verification

- Command that must pass: `pnpm --filter @todasaude/api exec tsc --noEmit`
- Boot check, with the local Postgres up: `pnpm --filter @todasaude/api dev` starts without `UnknownDependenciesException` (the `ARQUIVOS_CAMPANHA` provider resolves into `CampanhasController`), `GET http://localhost:4010/campanhas` without `authorization` answers 401 `{ "mensagem": "Sessão inválida." }`, and `POST /campanhas` with a body but no token answers 401 before multer touches the file. A wiring mistake that `tsc` cannot see shows up here, not only in task 6.
- Acceptance criteria covered: 1, 2 and 3, server side (proven by task 6); 4 is the front's.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #44`.
