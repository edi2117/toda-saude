✅ Status: Complete

# Task 3: Guarda e catálogo

## Context

You are implementing part of a larger feature. Read this first:
- **Spec**: [`planning/12-criar-profissional-cbo/spec.md`](../spec.md) — ALL requirements, technical decisions, patterns and standards. Follow it strictly; do not deviate. If reality contradicts the spec, STOP and follow the deviation protocol (do not improvise silently).

Premises this task leans on, from `## Premissas medidas`: the catalog has 83 codes; the token is opaque and the guard trusts `GET /v1/sessoes/atual` of the authentication service, reading the account through `GET /v1/contas/:id` when name, email or role is missing, as the spec states; the dev seed account is `gestao` / `gestao@todasaude.local`.

The code lives in this repository (`toda-saude-municipal-ia/`), its own git repository. Run every git command from its root. Work happens on the feature branch named in the spec's `## Execution` (already checked out by `/gm-implement`).

This is task 3 of 7. Tasks 1 and 2 are already in the codebase.

## Scope

Spec sections: the guard and the first-`gestao`-login insert in `### API`, plus `GET /cbos` and `GET /cbos/:codigo`. Also the `AUTENTICACAO_URL` and `AUTENTICACAO_CHAVE` entries in `services/api/docker-compose.yml`.

In: `services/api/src/auth/guard.ts`, the two catalog routes, and the `PortasAutenticacao` port (adapter `portasDaAutenticacao()` in `services/api/src/auth/autenticacao.ts`) that tests can fake. Do not edit the authentication service or its seed.

Out: `POST /profissionais`, edit, temporary password, `GET /eu`, and screens.

## Verification

- Command that must pass: `node --experimental-strip-types --test services/api/test/profissionais.test.ts`
- Keep earlier cases green. Add: each of `medicina`, `enfermagem`, `odontologia`, `apoio`, `vigilancia` and `gestao_unidade` gets 403 on `GET /cbos` with mensagem `Sem permissão para cadastrar profissional.`; no Bearer gets 401 `Sessão inválida.`; `gestao` receives 83 codes and `GET /cbos/225130` returns medicina and CRM. `PortasAutenticacao` is faked.
- Acceptance criteria covered: the catalog half of criterion 4, and criterion 3 for the catalog route.

## Completion Checklist

- [x] Everything in scope implemented per the spec
- [x] Verification command green
- [x] Code compiles; no unused imports/variables

## Workflow

1. Implement; run the checklist.
2. Present the summary: the verification result first, then a risk-ranked reading order — what deserves a careful look and why, not a changelog.
3. Commit from the repository root, message ending with the trailer `Card: #12` — and put that commit to the human as a choice (*ação irreversível*), never as consent to be typed.
4. Flip the first line of this file to `✅ Status: Complete`.
