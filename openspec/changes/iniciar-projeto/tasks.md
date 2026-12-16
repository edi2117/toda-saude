# Tasks

A primeira fatia é o cadastro. Fila, conduta, painel e campanha ficam nas outras changes e não entram aqui.

## 1. Monorepo

- [ ] 1.1 Criar o workspace pnpm com `apps/paciente`, `apps/atendimento`, `apps/gestao`, `services/api`, `packages/contracts`, `packages/ui` e `packages/api-client`. Verificar que `pnpm install` termina e que os três clientes e a API sobem.
- [ ] 1.2 Subir PostgreSQL 16 com PostGIS e as tabelas de usuário, paciente, profissional, administrador e CBO. Verificar que a migração aplica numa base vazia.

## 2. Identidade

- [ ] 2.1 Subir o serviço de autenticação local com os papéis `cidadao`, `medicina`, `enfermagem`, `odontologia`, `apoio`, `gestao`, `vigilancia` e `gestao_unidade`. Semear um `gestao` ativo fora das telas. Verificar o login dessa semente.
- [ ] 2.2 Fazer a API recusar rota sem token e sem o papel exigido. Verificar uma rota de cadastro sem token e com token de outro papel.

## 3. Catálogo CBO

- [ ] 3.1 Carregar `cadastros/cbo-cabergs-tiss-2021.csv` de forma idempotente. Verificar 83 códigos e que 225130 resolve para `medicina` e CRM.
- [ ] 3.2 Recusar código ausente. Verificar a resposta da API.

## 4. Cadastro na gestão

- [ ] 4.1 Criar profissional só com papel `gestao`, com papel e conselho derivados do CBO, e usuário em `convite_pendente`. Verificar o 225130 e a recusa vinda de `vigilancia`. Spec: `app-gestao/specs/profissionais`.
- [ ] 4.2 Deixar serviço social fora do formulário. Verificar a lista de opções.
- [ ] 4.3 Inativar profissional bloqueando o login e conservando a ficha. Verificar que o usuário não entra.
- [ ] 4.4 Criar administrador `gestao`, `vigilancia` e `gestao_unidade` sem CBO. Verificar que `vigilancia` não abre `/cadastros/profissionais`. Spec: `app-gestao/specs/administradores`.
- [ ] 4.5 Impedir o `gestao` de inativar a si mesmo e de inativar o último `gestao` ativo. Verificar a recusa.
- [ ] 4.6 Recusar qualquer rota de paciente na gestão. Verificar o erro.

## 5. Cadastro no atendimento

- [ ] 5.1 Criar paciente na unidade do profissional, origem `equipe`, sem usuário. Verificar a ficha na unidade e a ausência de conta. Spec: `app-atendimento/specs/cadastro-equipe`.
- [ ] 5.2 Buscar por nome e CPF só na unidade. Verificar “já cadastrado” sem ficha para outra unidade, e edição sem segunda ficha na própria.
- [ ] 5.3 Enviar convite e ligar a conta só quando e-mail e CPF forem os da ficha. Verificar que um CPF divergente não liga.

## 6. Cadastro no app do paciente

- [ ] 6.1 Abrir `/cadastrar` e gravar paciente `autocadastro` mais usuário `cidadao` ativo. Verificar que um CPF novo entra no próprio cadastro. Spec: `app-paciente/specs/autocadastro`.
- [ ] 6.2 Recusar CPF repetido. Verificar a ficha da equipe sem conta e a conta já ativa, sem dado clínico na resposta.
- [ ] 6.3 Garantir que a sessão mostra só a pessoa autenticada. Verificar que a home não traz outro paciente.

## Workflow follow-up

- Cartão, consulta, prescrição, vacina e evento pessoal: tasks 2 e 3 de `app-paciente`.
- Fila e conduta: tasks 2 e 3 de `app-atendimento`.
- Painel e campanha: task 3 de `app-gestao`.
