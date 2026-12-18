✅ Status: Complete

# Task 4: Controller de usuários (usuarios.controller.ts)

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/81-criar-cadastro-de-usuario-perfis/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

The code lives in the `toda-saude-municipal-ia/` directory of the workspace — **its own git repository**; run every git command from inside it. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 4 of 7. Depends on task 3 (service).

## Scope

Create `services/api/src/usuarios/usuarios.controller.ts`:
- `@Post('gestao/usuarios') criar(@Body() corpo: unknown, @Headers('authorization') autorizacao?)` — `@HttpCode(201)`, `@UseGuards(AdminGestorGuard)`, usa `usuariosService.criarUsuario`, `chamar()` envolve `ErroHttp` → `HttpException`
- `@Get('gestao/usuarios') listar(@Headers('authorization') autorizacao?)` — `@UseGuards(AdminGestorGuard)`, retorna `Unidade[]` com perfil, situacao, motivoInativacao, inativadoEm, inativadoPor
- `@Post('gestao/usuarios/:id/inativar') inativar(@Param('id') id, @Body() body: { motivo: string }, @Headers('authorization') autorizacao?)` — `@UseGuards(AdminGestorGuard)`, valida motivo, chama `usuariosService.inativarUsuario`
- `deps()` retorna `{ pool, portas, autenticacao }`
- Registrar `UsuariosController` em `services/api/src/app.module.ts`

## Verification

- `npx tsc --noEmit -p services/api/tsconfig.json` green
- Testes de integração: rotas respondem 201/200/403/409 conforme especificado; guard AdminGestorGuard bloqueia perfis sem permissão

## Completion Checklist

- [ ] Controller created per spec
- [ ] Verification commands green
- [ ] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from inside `toda-saude-municipal-ia/`, message ending with the trailer `Card: #85` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.