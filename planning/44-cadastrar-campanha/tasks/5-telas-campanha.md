✅ Status: Complete
Onda: 3
Depende de: 3, 4
Toca: `apps/gestao/app/cadastros/campanhas/page.tsx`, `apps/gestao/app/cadastros/campanhas/novo/page.tsx`
Camada: front

# Task 5: Telas de lista e de formulário da campanha

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/44-cadastrar-campanha/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premisses this task leans on, from `## Premissas medidas`: the two campaign pages exist on `main` as `TelaEspera` stubs, and the administration menu already points to `/cadastros/campanhas` and `/cadastros/campanhas/novo` (`shell-administracao.tsx:33-35`); `apps/gestao/app/page.tsx` does not exist on `main`; `acesso.ts` exports `urlDaApiPublica` and `useSessao`; `esquecerToken` lives in `sessao.ts`; `PROFISSIONAIS` screen behaviour is the pattern to copy on 401 and 403.

The code lives in the repository of the spec's `## Execution` (`toda-saude-municipal-ia/`). Run every git command from its root. Work happens on the feature branch named there (already checked out by the `implementar` step).

This is task 5 of 7. Tasks `3` (API client, `Aviso`) and `4` (endpoints) are already in the code, so the screens can be exercised against the real API in the branch. This wave also has task `6` (API tests), on the other layer; it does not touch the screens. The dependency on task 4 is one of use, not of compilation: before it the screen would have no endpoint to save to, so the criterion would be proven by `tsc` alone.

## Scope

Spec section: `### Tela`, the two pages (`sessao.ts` is not touched).

In: `apps/gestao/app/cadastros/campanhas/page.tsx` (table with Título, Início, Fim, Folder, Exibir na web; dates as `DD/MM/AAAA`; empty state `Nenhuma campanha cadastrada.`; `Nova campanha` link); `apps/gestao/app/cadastros/campanhas/novo/page.tsx` (fields, no HTML `required`, `FormData` with `true`/`false`, the file only when chosen, the legend `JPEG, PNG ou WebP, até 5 MB`, `gravando` set before the `await`, success keeps the button disabled and calls `mostrarAviso` then `router.push`). Both files replace the `TelaEspera` stub; the `shell-administracao` stays around them and no home link is created.

Out: `app/aviso.tsx`, `layout.tsx`, `sessao.ts`, the shell/menu, the API client and the API (tasks 2–4). Do not edit the `shell-administracao`, do not add edit/inactivate/delete actions, do not use `window.location.assign` after success.

## Verification

- Command that must pass: `pnpm --filter @todasaude/gestao exec tsc --noEmit`
- With the local stack up (Postgres migrated, API and MinIO from `services/api/docker-compose.yml`, and the authentication service from `services/autenticacao/docker-compose.yml`), walk the save flow once: `/cadastros/campanhas/novo` → save without image → the list shows the row; save with a JPEG → the row shows `Sim` in Folder. This is where the wave dependency on task 4 pays off. The store is shared: at the end, delete the rows you created (`delete from auditoria where ficha = 'campanha' and ficha_id = '<id>'; delete from campanha where id = '<id>';`) and the object (`mc rm --recursive --force local/fotos/campanha/<id>/`, with the `mc` alias of `services/api/docker-compose.yml`).
- Acceptance criteria covered: 1, 2 and 3, screen side (proven by task 7 and by the browser script of `## Verificação pós-deploy`).

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #44`.
