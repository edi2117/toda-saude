# Design

## Context

Não há código de aplicação. As regras das fichas estão nas changes `app-paciente`, `app-atendimento` e `app-gestao`. Esta change só abre o chão para a primeira fatia, o cadastro.

## Goals / Non-Goals

**Goals:**

- Workspace pnpm, API NestJS, PostgreSQL 16 e serviço de autenticação no ar.
- Semente `gestao`, catálogo CBO e as quatro fichas gravadas pela API.

**Non-Goals:**

- Fila, conduta, cartão clínico além do cadastro, painel, mapa, campanha, FHIR, MinIO e Redis.
- Tela que grave no banco sem passar pela API.

## Decisions

1. **A ordem é gestão, atendimento, paciente.** Sem o `gestao` semeado não há profissional. Sem profissional não há cadastro de equipe. O autocadastro do paciente não depende dos dois e pode ser feito em paralelo depois da API.
2. **Papéis no serviço de autenticação, ficha no PostgreSQL.** A sessão do serviço traz o papel. A ficha de profissional guarda o CBO e o conselho.
3. **O CSV entra por migração ou seed idempotente.** Rodar de novo não duplica código.

## Risks / Trade-offs

- [Semente perdida] → sem um `gestao` ativo o cadastro de profissional para. A semente fica documentada no compose, não numa tela.
