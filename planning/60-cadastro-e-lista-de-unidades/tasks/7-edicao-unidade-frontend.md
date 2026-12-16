❌ Status: Not Started

# Task 7: Edição de unidade

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/60-cadastro-e-lista-de-unidades/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 7 of 7. Tasks 1–6 (contrato, backend, cliente, testes, lista, cadastro) are already in the codebase.

## Scope

Tela de edição de unidade, padrão de `apps/gestao/app/cadastros/profissionais/[id]/page.tsx`:
- `apps/gestao/app/cadastros/unidades/[id]/page.tsx` — client component; `useParams<{ id: string }>()`; carrega `obterUnidade(base, token, id)` no `useEffect`; 404 → "Unidade não found."; preenche formulário igual ao de novo (nome, endereço, telefone, e-mail, horário obrigatórios; responsável e foto opcionais; foto atual mostrada como miniatura); `atualizarUnidade(base, token, id, formulario)` via `FormData` + `removerFoto = "true"` quando o usuário clica "Excluir foto"; aviso de sucesso; botão "Salvar"; sessão inválida → `esquecerToken()`; 403 → `SEM_PERMISSAO`.

Out of scope: exclusão de unidade (fora do escopo do card).

Depends on: task 3 (cliente `obterUnidade`/`atualizarUnidade` existentes) e task 6 (formulário de cadastro como referência).

## Verification

- `npx tsc --noEmit -p apps/gestao/tsconfig.json` green.
- Abrir `/cadastros/unidades/:id` com sessão de gestão: carrega os dados da unidade; editar responsável/foto/campos e salvar reflete na lista; excluir foto remove a miniatura e `foto_chave`; unidade inexistente → 404.

## Completion Checklist

- [ ] `[id]/page.tsx` criado per spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #60` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
