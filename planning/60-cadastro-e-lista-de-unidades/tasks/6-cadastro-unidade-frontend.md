❌ Status: Not Started

# Task 6: Cadastro de unidade (novo)

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/60-cadastro-e-lista-de-unidades/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 6 of 7. Tasks 1–5 (contrato, backend, cliente, testes, lista) are already in the codebase.

## Scope

Tela de criação de unidade, padrão de `apps/gestao/app/cadastros/campanhas/novo/page.tsx` (grid 2 colunas, `controle`, `Campo`, `mostrarAviso`):
- `apps/gestao/app/cadastros/unidades/novo/page.tsx` — client component; formulário com campos Nome, Endereço, Telefone, E-mail, Horário de funcionamento (obrigatórios), Responsável e Foto (opcionais, input `type="file" accept="image/jpeg,image/png,image/webp"`, aviso "JPEG, PNG ou WebP, até 5 MB"); envia `FormData` via `criarUnidade(base, token, formulario)`; validação client-side mínima (obrigatórios preenchidos) + mensagens da API; botão "Salvar unidade"; sucesso → aviso "Unidade salva com sucesso." e `router.push("/cadastros/unidades")`; sessão inválida → `esquecerToken()` + aviso.

Out of scope: edição (`[id]`), lista (já feita na task 5).

Depends on: task 3 (cliente `criarUnidade` existente) e task 5 (lista existe para redirecionar).

## Verification

- `npx tsc --noEmit -p apps/gestao/tsconfig.json` green.
- Abrir `/cadastros/unidades/novo` com sessão de gestão: preencher obrigatórios, salvar, unidade aparece na lista; anexar foto JPEG/PNG/WebP ≤ 5 MB e salvar → `foto_chave` gravada; foto inválida/tamanho excedido → aviso da API; cancelar/voltar para a lista.

## Completion Checklist

- [ ] `novo/page.tsx` criado per spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #60` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
