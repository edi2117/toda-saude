❌ Status: Not Started

# Task 5: Lista de unidades na gestão

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/60-cadastro-e-lista-de-unidades/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 5 of 7. Tasks 1–4 (contrato, backend, cliente, testes) are already in the codebase.

## Scope

Substituir o stub `TelaEspera` da lista de unidades pela tela real, padrão de `apps/gestao/app/cadastros/profissionais/page.tsx`:
- `apps/gestao/app/cadastros/unidades/page.tsx` — client component; busca `listarUnidades(base, token, q)` com `urlDaApiPublica()` + `useSessao()` (importar de `../profissionais/acesso`); tabela com colunas Nome, Endereço, Telefone, E-mail, Horário, Responsável, Foto (miniatura `` 32x32 com `src={`/v1/unidades/${id}/foto`}` quando `fotoChave`, senão célula vazia) + coluna ação com link Editar (`/cadastros/unidades/${id}`); busca apenas por nome (input), insensível a acentos é na API; paginação de 20 no cliente; estado vazio "Nenhuma unidade cadastrada."; erro e sessão inválida tratados como em campanhas/profissionais; botão "Nova unidade" → `/cadastros/unidades/novo`; `Card`, `Table`, `Button` de `@/components/ui/*`.

Out of scope: cadastro (`novo`), edição (`[id]`).

Depends on: task 3 (cliente `listarUnidades` existente).

## Verification

- `npx tsc --noEmit -p apps/gestao/tsconfig.json` green (frontend compila).
- Abrir `/cadastros/unidades` com sessão de gestão: lista renderiza, busca por nome filtra, paginação mostra 20 por página.

## Completion Checklist

- [ ] `page.tsx` da lista criado per spec (substitui o stub `TelaEspera`)
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #60` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
