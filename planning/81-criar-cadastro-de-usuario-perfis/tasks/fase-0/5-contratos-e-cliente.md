✅ Status: Complete

# Task 5: Contratos Zod e cliente da API

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/81-criar-cadastro-de-usuario-perfis/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 5 of 7. Depends on tasks 1-4 (backend ready).

## Scope

Create/update:
- `packages/contracts/src/usuarios.ts` (novo): 
  - `corpoUsuarioComum = z.object({ nome: texto('Nome', 120), nascimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (AAAA-MM-DD)'), cpf: z.string().regex(/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/, 'CPF inválido'), sexo: z.enum(['M','F','O']), telefone: z.string().regex(/^\+?\d{10,11}$/, 'Telefone inválido'), email: z.string().email('E-mail inválido').toLowerCase() })`
  - `corpoUsuarioPaciente = corpoUsuarioComum.extend({ perfil: z.literal('paciente'), logradouro: texto('Logradouro', 120), numero: texto('Número', 20), complemento: z.string().max(60).optional(), bairro: texto('Bairro', 80), municipio: texto('Município', 80), uf: z.string().length(2), cep: z.string().regex(/^\d{5}-?\d{3}$/, 'CEP inválido'), cns: z.string().regex(/^\d{15}$/, 'CNS inválido').optional() })`
  - `corpoUsuarioProfissional = corpoUsuarioComum.extend({ perfil: z.literal('profissional'), cbo: z.string().regex(/^\d{6}$/, 'CBO inválido'), conselho: z.enum(['CRM','COREN','CREFITO','CRO','CRP','CRF','CRMV','CRN','CRB','CRQ','CAU','CRA','CRQ','CRV']), numeroConselho: z.string().min(1), ufConselho: z.string().length(2), unidadeId: z.string().uuid(), equipeId: z.string().uuid().optional(), microareaId: z.string().uuid().optional(), tipoVinculo: z.enum(['autonomo','clt','socio','cooperado','estatutario','residente']), cns: z.string().regex(/^\d{15}$/, 'CNS inválido').optional() })`
  - `corpoUsuarioGestao = corpoUsuarioComum.extend({ perfil: z.enum(['admin','gestor']) })`
  - `corpoUsuario = z.discriminatedUnion('perfil', [corpoUsuarioPaciente, corpoUsuarioProfissional, corpoUsuarioGestao])`
  - `type CorpoUsuario = z.infer<typeof corpoUsuario>`
  - `type UsuarioLista = { id, nome, email, perfil, situacao, motivoInativacao, inativadoEm, inativadoPor }`
  - `type RespostaCriarUsuario = { usuario: UsuarioLista; senhaTemporaria: string }`
  - `carregarCorpoUsuario(diretorio)` padrão `carregarCorpoCampanha`
- `packages/contracts/src/cadastro-paciente.ts` (novo): estende `profissional.ts` para campos obrigatórios de criação (CBO, conselho, número, UF, unidade, equipe, microárea, tipo_vinculo não vazios)
- `packages/api-client/src/usuarios.ts` (novo): `criarUsuario`, `listarUsuarios`, `inativarUsuario` usando `FormData`/`JSON` conforme rota
- `packages/api-client/src/index.ts`: exporta `usuarios.ts`

## Verification

- `npx tsc --noEmit -p packages/contracts/tsconfig.json` green
- `npx tsc --noEmit -p packages/api-client/tsconfig.json` green
- Smoke test: `node --input-type=module -e "import('./packages/contracts/src/usuarios.ts').then(m=>console.log('usuarios ok', Object.keys(m)))"`

## Completion Checklist

- [ ] All files created/updated per spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #85` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.