❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `services/api/src/campanhas/arquivos.ts`, `services/api/src/campanhas/minio.ts`, `services/api/src/app.module.ts`, `services/api/src/main.ts`, `services/api/package.json`, `pnpm-lock.yaml`
Camada: back

# Task 2: Adaptador de arquivos e provider do bucket

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/44-cadastrar-campanha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premisses this task leans on, from `## Premissas medidas`: the MinIO buckets are `fotos`, `planos-de-parto` and `anexos`; `services/api/docker-compose.yml:33-35` already carries `S3_ENDPOINT`, `S3_ACCESS_KEY` and `S3_SECRET_KEY` (the root credentials); `services/api/package.json` has no S3 client; the `feat/39` spec reserves `services/api/src/arquivos/portas.ts` and `arquivos/minio.ts` with another contract, which is why this adapter lives under `campanhas/`.

The code lives in the repository of the spec's `## Execution` (`toda-saude-municipal-ia/`). Run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 2 of 7. This wave also has tasks `1` and `3`, in other worktrees; the HTTP layer (task 4) does not exist yet, so nothing consumes the provider here.

## Scope

Spec section: `### API`, the paragraph that declares `ARQUIVOS_CAMPANHA`, `PortasArquivo`, `minioDaCampanha()` and the `AppModule.register`/`main.ts` wiring.

In: `services/api/src/campanhas/arquivos.ts` (token `ARQUIVOS_CAMPANHA`, type `PortasArquivo` with `guardar` and `apagar`, no bucket parameter), `services/api/src/campanhas/minio.ts` (`@aws-sdk/client-s3`, `forcePathStyle`, fixed bucket `fotos`, keys only under `campanha/`, `Error` for any other key and for missing env), the `arquivos` provider in `app.module.ts`, the call in `main.ts`, and the dependency in `services/api/package.json` (`pnpm add -F @todasaude/api @aws-sdk/client-s3`). The S3 client is built inside `guardar` and `apagar`, after the key check, and cached in a module variable after the first valid call: the factory reads no env and creates no client, so task 6 can call `minioDaCampanha()` and prove the refusal without credentials and without a fake, and a sequence of uploads does not hand-shake again.

Out: `services/api/src/arquivos/` (belongs to `feat/39`), the presigner, the `minio` client, HTTP routes, the screens. Do not log the secret key nor any signed URL.

## Verification

- Command that must pass: `pnpm --filter @todasaude/api exec tsc --noEmit`
- The prefix guard is proven by task 6 through the public factory; here the code only has to compile and wire.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #44`.
