# Proposal

## Why

As changes `app-paciente`, `app-atendimento` e `app-gestao` descrevem telas. O repositório ainda não tem monorepo, API nem o primeiro administrador. Sem isso o cadastro não começa.

## What Changes

- Sobe o monorepo pnpm com os três clientes e a API.
- Sobe PostgreSQL e o serviço de autenticação local com a semente do primeiro papel `gestao`.
- Carrega o catálogo CBO e entrega o cadastro das quatro fichas: usuário, paciente, profissional e administrador.
- Deixa fila, conduta, painel e campanha para as tasks seguintes das outras changes.

## Capabilities

### New Capabilities

- `monorepo`: os três clientes e a API sobem no mesmo workspace, e só a API grava.
- `identidade-inicial`: o primeiro administrador `gestao` existe antes de qualquer tela de cadastro.
- `catalogo-cbo`: os 83 códigos da tabela TISS estão na base e definem papel e conselho.

### Modified Capabilities

- (nenhuma — o comportamento das fichas continua nas changes `app-paciente`, `app-atendimento` e `app-gestao`)

## Impact

- Pastas `apps/paciente`, `apps/atendimento`, `apps/gestao`, `services/api`, `packages/contracts`, `packages/ui`, `packages/api-client`.
- Compose com PostgreSQL 16. Serviço de autenticação local com os papéis `cidadao`, `medicina`, `enfermagem`, `odontologia`, `apoio`, `gestao`, `vigilancia`, `gestao_unidade`.
- Arquivo `cadastros/cbo-cabergs-tiss-2021.csv`.
