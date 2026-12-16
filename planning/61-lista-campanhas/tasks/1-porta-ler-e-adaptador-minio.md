❌ Status: Not Started

# Task 1: Preparar o worktree e criar `PortasArquivo.ler` com o adaptador MinIO

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/61-lista-campanhas/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia-lista-campanhas-componente/` directory of the workspace (`toda_saude/`) — **its own git worktree of the repo**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (`feat/lista-campanhas-componente`, already checked out in this worktree). The commits `4af3b9c`, `833b61a` and `d0cdfa1` already on it are part of the card.

This is task 1 of 6. No earlier task exists.

Premises this task leans on (spec `## Premissas medidas`): `PortasArquivo` has only `guardar` and `apagar` (`arquivos.ts:3-6`); only `minioDaCampanha` and the test's `arquivoFalso` implement it; the API suite passes 30 of 30 on the base; the MinIO uses admin credentials today, so `GetObject` needs no new permission.

## Scope

**Preparação do worktree (primeiro passo).** `node_modules` and `apps/gestao/node_modules` at the worktree root are **symbolic links to the `-dev` checkout**, left from an earlier typecheck. Installing through them would write into `-dev`, which receives no code. Remove only the two links (`rm` of each link, never `rm -r`, never with a trailing slash), then install for real in this worktree with a throwaway container, from the worktree root:

`docker run --rm -u 1000:1000 -v "$PWD":/repo -w /repo -e HOME=/tmp todasaude-node:dev pnpm install --frozen-lockfile`

After it, `services/api/node_modules` and `apps/gestao/node_modules` exist as real directories. Nothing from this step is committed (`node_modules` is ignored).

**Código** — spec `### API — porta de arquivo e adaptador MinIO` only:
- `services/api/src/campanhas/arquivos.ts`: add `ler` to `PortasArquivo`.
- `services/api/src/campanhas/minio.ts`: `GetObjectCommand` and `ler` (404 / `NoSuchKey` returns `null`, any other failure throws).
- `services/api/test/campanhas.test.ts`: `arquivoFalso` gains `ler` and `falharLer` (spec `## Plano de testes`, API table) and the new test `adaptador ler`, following the pattern of `adaptador recusa chave fora de campanha/`.

Does NOT cover: the service, the controller route, the client, anything in `apps/gestao`.

## Verification

- Commands that must pass, from the worktree root:
  - `node --test services/api/test/campanhas.test.ts` (needs the dev stack up: Postgres, Redis, MinIO and the auth service on 127.0.0.1:4020; baseline is 30 passing)
  - `services/api/node_modules/.bin/tsc --noEmit -p services/api`
- Acceptance criteria covered: 4 (the adapter part: `ler` returns the bytes, `null` for a missing object, and refuses a key outside `campanha/`).

## Completion Checklist

- [ ] Worktree links removed and dependencies installed for real, with no change under `-dev`
- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia-lista-campanhas-componente/`, message ending with the trailer `Card: #61` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
