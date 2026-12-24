❌ Status: Not Started
Onda: 3
Depende de: 2, 3, 4, 5, 6
Toca: `apps/atendimento/test/sessao.test.ts`, `apps/atendimento/test/estacao.test.ts`, `apps/atendimento/test/telas.test.ts`, `apps/atendimento/app/`
Camada: test

# Task 7: Testes do app — sessão, estação e varredura das telas

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/104-estacao-atendimento/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the repository of the spec's `## Execution`; run every command from the root of the worktree this session was started in, never in the main checkout `toda-saude-municipal-ia/`. Work happens on the branch the `implementar` step already checked out there (the feature branch, or a task branch the conductor merges into it).

This is task 7 of 7. As tasks de `Depende de:` já estão no código; outras desta onda correm ao mesmo tempo em outras worktrees e não estão aqui. Nenhuma outra task corre nesta onda.

Premissas em que esta task se apoia (linhas de `## Premissas medidas`):
- O app de atendimento hoje é esqueleto (as tasks 2, 3 e 4 o substituíram)

## Scope

- Em `### Testes do app`, o molde; em `## Plano de testes`, os itens `sessao.test.ts` (inclui `oficioInicial`, que mora em `estacao/demo.ts`), `estacao.test.ts` e `telas.test.ts` inteiros.
- Em `telas.test.ts`, a asserção de que nenhum arquivo do app contém `esqueci-senha` fica num `test()` só dela, com `#40` no nome: o #40 cria essa rota e vai trocar o teste.
- Fechar a frente com os comandos completos do `## Plano de testes`, abaixo, mais as suítes da API que usam `guard.ts` por outros caminhos.
- No resumo, entregar o que a spec manda pôr na descrição da PR: o roteiro de cadastro do profissional de teste (`## Verificação pós-deploy`, passo 1) e os conflitos conhecidos com as branches do #73 e do #99.

Fora: comportamento novo em `apps/atendimento/app`, que está no `Toca` só para corrigir defeito que os testes acharem, e qualquer código de `services/`. Se um caso da spec falhar por defeito do código, não afrouxe o teste: corrija o defeito no código do `Toca`, no mínimo para cumprir a spec e sem mudar assinatura exportada, e relate a correção no resumo. Se for a spec que está errada, siga o protocolo de desvio. O QA no `dev` (`## Verificação pós-deploy`) é de outro passo.

## Verification

Worktree nova não traz `node_modules`: rode antes `pnpm install --frozen-lockfile` na raiz.

- Commands that must pass:
  - `node --test apps/atendimento/test/sessao.test.ts apps/atendimento/test/credencial.test.ts apps/atendimento/test/estacao.test.ts apps/atendimento/test/telas.test.ts apps/gestao/test/clientes.test.ts`
  - `node --test services/api/test/atendimento-senha.test.ts services/api/test/clientes-guard.test.ts services/api/test/clientes-isolamento.test.ts` (na raiz, com o Postgres do compose no ar)
  - `node --test services/api/test/profissionais.test.ts services/api/test/profissionais-contrato.test.ts services/api/test/profissionais-foto.test.ts services/api/test/pacientes.test.ts services/api/test/pacientes-contrato.test.ts services/api/test/campanhas.test.ts services/api/test/unidades.test.ts services/api/test/clientes-migracao.test.ts` (verdes antes desta frente). `clientes.test.ts` fica de fora: já falha na `dev`, porque o seu `after` exige que o banco local não tenha a migration 010, que já foi aplicada
  - `pnpm --filter @todasaude/atendimento exec tsc --noEmit`, `pnpm --filter @todasaude/api exec tsc -p tsconfig.json --noEmit`
  - `NEXT_TELEMETRY_DISABLED=1 pnpm --filter @todasaude/atendimento exec next build`
- Acceptance criteria covered: CA1, CA2, CA3 e CA5, na parte verificável sem navegador.

## Completion Checklist

- [ ] Everything in scope implemented per the spec
- [ ] Verification command(s) green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Flip the first line of this file to `✅ Status: Complete` — **before** the commit, so the `✅` goes in it.
4. Commit from the worktree root, message ending with the trailer `Card: #104`.
