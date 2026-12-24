❌ Status: Not Started
Onda: 1
Depende de: —
Toca: `apps/atendimento/tsconfig.json`, `apps/atendimento/app/layout.tsx`, `apps/atendimento/app/globals.css`, `apps/atendimento/app/textos.ts`, `apps/atendimento/app/sessao.ts`, `apps/atendimento/app/credencial.ts`
Camada: front

# Task 2: Atendimento — textos, sessão, credencial e casca visual

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/104-estacao-atendimento/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every command from the root of the worktree this session was started in, never in the main checkout `toda-saude-municipal-ia/`. Work happens on the branch the `implementar` step already checked out there (the feature branch, or a task branch the conductor merges into it).

This is task 2 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. A task 1 corre nesta mesma onda e cria o `PUT /atendimento/senha`; aqui, escreva a chamada pelo contrato da spec. As telas são das tasks 3 e 4.

Premissas em que esta task se apoia (linhas de `## Premissas medidas`):
- `POST {AUTENTICACAO}/v1/sessoes` devolve `token`, `papel`, `nome` e `email`
- `POST /v1/auth/validar` devolve …
- `GET /eu` devolve `tipo, email, situacao, papel`, sem nome
- `DELETE /v1/sessoes/atual` encerra a sessão …
- O navegador do app (porta 3012) pode chamar `DELETE` na autenticação e `PUT` na API …
- O app de atendimento hoje é esqueleto

## Scope

- `### App: textos` — `textos.ts` com todas as frases, inclusive as que só as tasks 3 e 4 usam.
- `### App: sessão e credencial` — `sessao.ts` e `credencial.ts` inteiros.
- `### App: casca visual` — `globals.css` com **todas** as classes listadas (as tasks 3 e 4 só consomem este arquivo, não o editam) e `layout.tsx`. A fonte do CSS é o protótipo; o caminho absoluto está em `## References`, fora do repositório e só para leitura (sha256 medido em 24/12/2026: `2ddd1ef95f0436f61911f4f099fbd2f5cf82fdc31578b604c88145ab8727d186`; os números de linha da spec valem para essa versão). Se não conseguir ler o arquivo, pare e relate; não invente o conteúdo.
- `tsconfig.json` com `"test"` em `exclude`, como manda a spec. A branch do #73 (fora da `dev`) mexe na mesma linha; não siga a versão dela.

Fora: as páginas (`page.tsx`, `entrar/`, `estacao/`), a remoção de `status.tsx` (task 4, que reescreve quem o importa) e os testes (tasks 6 e 7).

## Verification

Worktree nova não traz `node_modules`: rode antes `pnpm install --frozen-lockfile` na raiz.

- Commands that must pass:
  - `pnpm --filter @todasaude/atendimento exec tsc --noEmit`
  - `NEXT_TELEMETRY_DISABLED=1 pnpm --filter @todasaude/atendimento exec next build`
  - `for c in shell brand toast role section-title row btn btn-ghost tag amber teal desk toprow split fields panel hint sync search qbtn person copilot note login-screen login-card login-brand brand-mark login-eyebrow field login-error login-note login-btn login-foot link-btn load-screen spinner error-screen erro-box hero papeis papel-card demo-faixa; do grep -qE "\.$c([^a-zA-Z0-9_-]|$)" apps/atendimento/app/globals.css || echo "falta .$c"; done` não imprime nada
  - `sessao.ts` carrega puro no Node e decide certo — o comando termina com código 0:
    ```bash
    node --input-type=module -e '
    import assert from "node:assert/strict";
    const s = await import(process.cwd() + "/apps/atendimento/app/sessao.ts");
    const v = (c) => ({ status: 200, corpo: { perfil: "profissional", situacao: "ativo", acoesRequeridas: [], ...c } });
    const eu = { status: 200, corpo: { situacao: "ativo", papel: "medicina" } };
    assert.equal(s.decidirAcesso("medicina", v({}), eu).tipo, "estacao");
    assert.equal(s.decidirAcesso("medicina", v({ acoesRequeridas: ["UPDATE_PASSWORD"] }), null).tipo, "primeira-senha");
    assert.equal(s.decidirAcesso("gestao", v({}), eu).tipo, "recusar");
    assert.equal(s.decidirAcesso("medicina", { status: 502, corpo: null }, null).tipo, "indisponivel");
    '
    ```
- Acceptance criteria covered: base de CA1, CA2, CA3 e CA5; a prova automatizada vem nas tasks 6 e 7.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #104`.
