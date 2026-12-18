✅ Status: Complete

# Task 3: Serviço de criação de usuário (usuarios.service.ts)

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/81-criar-cadastro-de-usuario-perfis/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 3 of 7. Depends on tasks 1-2 (migration, guard/mapper).

## Scope

Create `services/api/src/usuarios/usuarios.service.ts`:
- `DependenciasUsuarios = Dependencias & { autenticacao: PortasAutenticacao }` (reuso `PortasAutenticacao` de `services/api/src/auth/portas.ts`)
- `criarUsuario(pedido, deps, esquema)`:
  - `exigirAdminOuGestor` (usa guard da task 2)
  - Carrega esquema Zod dinâmico (`carregarCorpoUsuario`) de `packages/contracts/src/usuarios.ts`
  - Valida corpo: campos comuns (nome, nascimento, CPF, sexo, telefone, e-mail) + específicos por perfil:
    - `paciente`: endereço completo (logradouro, número, complemento, bairro, município, UF, CEP); CNS opcional
    - `profissional`: CBO, conselho, número, UF, unidade, equipe, microárea, `tipo_vinculo`; CNS opcional
    - `admin`/`gestor`: só campos comuns
  - Validações: e-mail minúsculo único em `usuario`; CPF único em `paciente`/`profissional`; CNS única quando informada; unicidade composta `(conselho, uf_conselho, numero_conselho)` e CPF único em `profissional`; conferência CBO no catálogo; nascimento no passado; formatos telefone/CEP/CPF
  - Deriva papel externo via `perfilParaPapel` (task 2); gera senha temporária
  - Cria conta externa via `autenticacao.criarUsuario({ papel, senhaTemporaria: true })` → `contaId`
  - Transação local: `usuario` (perfil, situacao='ativo', conta_id) + ficha (`paciente` ou `profissional` com `origem='equipe'`, `situacao='ativo'`) + auditoria (`ficha='usuario'`, `acao='criar'`)
  - Se falhar transação: apaga conta externa; se exclusão falhar → 502, loga `contaId` órfã
  - Resposta 201 com corpo da ficha + senha temporária (não logada)
- `listarUsuarios(autorizacao, deps)`: `exigirAdminOuGestor`; select `usuario` com perfil, situacao, motivo_inativacao, inativado_em, inativado_por; order by nome
- `inativarUsuario(id, motivo, deps)`: `exigirAdminOuGestor`; valida hierarquia (admin/gestor não toca admin/gestor se for gestor; auto-inativação 409; último admin 409); motivo 1-500 chars; transação: `usuario.situacao='bloqueado'`, `motivo_inativacao`, `inativado_em=now()`, `inativado_por=usuarioId`, auditoria `acao='inativar'`; após commit, invalida sessões no Redis (`usuario:{id}:sessoes`) — best-effort, loga se falhar; resposta 200

## Verification

- `npx tsc --noEmit -p services/api/tsconfig.json` green
- Testes: criação por perfil (paciente, profissional, admin, gestor), senha temporária, transação órfã (falha local apaga conta externa; falha na exclusão responde 502 e loga), conflitos 409 (e-mail, CPF, CNS, conselho), validações 400, corpo obrigatório de profissional

## Completion Checklist

- [ ] Service created per spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #85` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.