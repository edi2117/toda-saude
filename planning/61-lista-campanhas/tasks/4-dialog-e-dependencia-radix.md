❌ Status: Not Started

# Task 4: `ui/dialog.tsx` e a dependência do Radix

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/61-lista-campanhas/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia-lista-campanhas-componente/` directory of the workspace (`toda_saude/`) — **its own git worktree of the repo**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out).

This is task 4 of 6. Tasks 1..3 are already in the codebase.

Premises this task leans on (spec `## Premissas medidas`): `@radix-ui/react-dialog` 1.3.4 resolves and uses the same `react-slot` 1.5.3 already in the lockfile; the lockfile of the task worktree is regenerated with a throwaway container (the amendment of 16/12/2026), never with `docker exec todasaude-gestao`, which mounts the `-dev` checkout.

## Scope

Spec section `### Gestão — components/ui/dialog.tsx`:
- `apps/gestao/package.json`: `"@radix-ui/react-dialog": "^1.3.4"`.
- `pnpm-lock.yaml`: regenerate from the worktree root with `docker run --rm -u 1000:1000 -v "$PWD":/repo -w /repo -e HOME=/tmp todasaude-node:dev pnpm install --lockfile-only`, then install the new package into the worktree with the same command without `--lockfile-only` and with `--frozen-lockfile`. Only `package.json` and `pnpm-lock.yaml` change; check `git diff --stat` shows no other tracked file touched by the install.
- `apps/gestao/components/ui/dialog.tsx`: the component as in the spec (`Dialog`, `DialogTitle`, `DialogDescription`, `DialogContent` with overlay and the `Fechar` button).
- `apps/gestao/test/campanhas.test.ts`: the source test that `ui/dialog.tsx` imports `@radix-ui/react-dialog`.

Does NOT cover: using the dialog anywhere (task 6), `CampanhaWeb`, the hook, `services/api`.

## Verification

- Commands that must pass, from the worktree root:
  - `node --test apps/gestao/test/*.test.ts`
  - `node apps/gestao/node_modules/typescript/bin/tsc --noEmit -p apps/gestao`
  - `grep -n "react-dialog@1.3.4" pnpm-lock.yaml` finds the lockfile entry
- Acceptance criteria covered: 5 (the modal base).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia-lista-campanhas-componente/`, message ending with the trailer `Card: #61` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
