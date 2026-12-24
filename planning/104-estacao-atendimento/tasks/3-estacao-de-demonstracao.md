❌ Status: Not Started
Onda: 2
Depende de: 2
Toca: `apps/atendimento/app/estacao/`
Camada: front

# Task 3: Atendimento — estação de demonstração em /estacao

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/104-estacao-atendimento/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every command from the root of the worktree this session was started in, never in the main checkout `toda-saude-municipal-ia/`. Work happens on the branch the `implementar` step already checked out there (the feature branch, or a task branch the conductor merges into it).

This is task 3 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. As tasks 4, 5 e 6 correm nesta mesma onda. `/entrar` e `/entrar/primeira-senha`, para onde a guarda manda, são da task 4.

Premissas em que esta task se apoia (linhas de `## Premissas medidas`):
- `POST /v1/auth/validar` devolve …
- `GET /eu` devolve `tipo, email, situacao, papel`, sem nome
- `DELETE /v1/sessoes/atual` encerra a sessão …

## Scope

- Em `### App: telas`, os três blocos de `app/estacao/`: `page.tsx` (guarda, reconsulta em segundo plano e saída), `estacao-view.tsx` e `demo.ts`.
- Fonte dos dados e da marcação: o protótipo; o caminho absoluto está em `## References`, fora do repositório e só para leitura (sha256 medido em 24/12/2026: `2ddd1ef95f0436f61911f4f099fbd2f5cf82fdc31578b604c88145ab8727d186`; os números de linha da spec valem para essa versão). Se não conseguir ler o arquivo, pare e relate; não invente o conteúdo.

Fora: `textos.ts`, `globals.css`, `sessao.ts` e `credencial.ts` (task 2: use, não edite), as outras páginas (task 4) e `estacao.test.ts`/`telas.test.ts` (task 7).

## Verification

Worktree nova não traz `node_modules`: rode antes `pnpm install --frozen-lockfile` na raiz.

- Commands that must pass:
  - `pnpm --filter @todasaude/atendimento exec tsc --noEmit`
  - `NEXT_TELEMETRY_DISABLED=1 pnpm --filter @todasaude/atendimento exec next build` — a lista de rotas inclui `/estacao`
  - `demo.ts` carrega puro no Node e responde certo — o comando termina com código 0:
    ```bash
    node --input-type=module -e '
    import assert from "node:assert/strict";
    const d = await import(process.cwd() + "/apps/atendimento/app/estacao/demo.ts");
    assert.deepEqual(d.PACIENTES_DEMO.map((p) => p.id), ["lucas", "mariana", "carlos", "helena"]);
    for (const termo of ["708.1104", "7081104", "jardim"])
      assert.deepEqual(d.filtrarFila(d.PACIENTES_DEMO, termo).map((p) => p.id), ["carlos"]);
    const r = d.aplicarConduta(d.PACIENTES_DEMO[2], { tipo: "programa", campo1: "sadio", campo2: "Hiperdia", orientacao: "x" }, "medico", "Ana", "Medicina");
    assert.equal(r.paciente.status, "sadio");
    '
    ```
  - `! grep -nE 'fetch\(|localStorage|sessionStorage|indexedDB|credencial' apps/atendimento/app/estacao/demo.ts apps/atendimento/app/estacao/estacao-view.tsx`
- Acceptance criteria covered: implementação de CA5; a prova automatizada vem na task 7 e o uso real, no QA.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #104`.
