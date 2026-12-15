❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `packages/api-client/src/campanhas.ts`, `packages/api-client/src/index.ts`, `apps/gestao/app/aviso.tsx`, `apps/gestao/app/layout.tsx`, `apps/gestao/app/cadastros/profissionais/sessao.ts`
Camada: front

# Task 3: Cliente da campanha, aviso global e login por rota

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/44-cadastrar-campanha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premisses this task leans on, from `## Premissas medidas`: `sessao.ts:3` hardcodes `REDIRECT`, `:35` only exchanges the code on `/cadastros/profissionais`, `:40` requires the PKCE verifier; `esquecerToken` lives in `sessao.ts:21`; `acesso.ts:19-27` calls `entrar()` once, on mount; the Keycloak client `todasaude-web` accepts `http://localhost:3013/*`; `apps/gestao/package.json` has no toast library; `profissionais.ts:56-65` is the error handling to copy.

The code lives in the repository of the spec's `## Execution` (`toda-saude-municipal-ia/`). Run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 3 of 7. This wave also has tasks `1` and `2`, in other worktrees; the campaign screens (task 5) and the source tests (task 7) do not exist yet.

## Scope

Spec sections: `### Cliente`, `### Tela` (the `sessao.ts` block and the `aviso.tsx`/`layout.tsx` paragraphs), and criterion 4 of `## Requisitos & critérios de aceite`.

In: `packages/api-client/src/campanhas.ts` (`Campanha`, `listarCampanhas`, `criarCampanha` with `FormData`, no `content-type` header, copied error handling) and its re-export; `apps/gestao/app/aviso.tsx` (module listeners, `mostrarAviso`, `assinarAviso`, the `Aviso` component fixed at the bottom-left for 5000 ms); `<Aviso />` mounted in `layout.tsx`; the allowlist in `sessao.ts` (`ENTRADAS`, `rotaDeEntrada`, `redirectAtual`, both `redirect_uri` uses, the `code` exchange restricted to the list).

Out: the campaign pages, the home link, the API. Do not edit `packages/api-client/src/profissionais.ts`, do not use Context or a toast library, do not touch the Keycloak realm file.

## Verification

- Command that must pass: `pnpm --filter @todasaude/gestao exec tsc --noEmit`
- Manual regression, with the API and the local Keycloak up: sign in through `/cadastros/profissionais` and through `/cadastros/profissionais/<id>` and confirm the return lands on the same page it left; open a route outside the list (the home, `/`) and confirm no `?code=` is exchanged and the page does not start a login. The campaign routes are exercised in task 5.
- Acceptance criteria covered: 4 (implemented here, proven by task 7 and by the browser script of `## Verificação pós-deploy`).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #44`.
