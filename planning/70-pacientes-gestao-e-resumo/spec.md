# Cadastro/ficha de pacientes na gestão e resumo clínico no app do paciente — Spec

## References
- Card: [#70](https://github.com/edi2117/toda-saude/issues/70) — repo `edi2117/toda-saude`
- Decisão no cofre: `claude/decisoes/2026-12-17-adotadas-as-specs-de-paciente-do-cofre-obsidian-healthcare-n.md`
- Specs de origem (cofre Obsidian `healthcare`): `patient-profile`, `patient-api`, `user-patient-management`, `patient-profile-photos`, `patient-database-backend`, `patient-summary`
- Sobreposição consciente: [#28](https://github.com/edi2117/toda-saude/issues/28) (Backlog) — após esta feature, o #28 fica só com “cancelar a própria conta” no app do paciente; listar/inativar/reativar na gestão passa a ser desta entrega

## Execution
- Repo: `edi2117/toda-saude` (working dir `toda-saude-municipal-ia/` / worktree `toda-saude-municipal-ia-70-pacientes-gestao-e-resumo/`)
- Base branch: `dev`
- Feature branches (épico):
  - Fase A: `feat/70-pacientes-gestao-e-resumo` (ou filha promovida `feat/<filho>-…`)
  - Fase B: branch do card-filho da Fase B, criada na promoção

## Fases (épico)

| Fase | Pronto quando… | Critérios de aceite |
| --- | --- | --- |
| **A — Gestão + API + migration + semente da gestão** | Lista, cadastro, ficha, convênio, foto, toggle de status e API de gestão funcionam em `http://localhost:3013/cadastros/pacientes`; migration aplicada; semente de pacientes na gestão | 1, 2 e 3 |
| **B — App do paciente + semente demo** | Resumo clínico autenticado em `http://localhost:3011` com gráficos SVG, `GET/POST /v1/paciente` e conta demo `paciente`/`paciente` | 4 |

Uma spec, uma pasta. Tasks em `tasks/fase-a/` e `tasks/fase-b/` após `/gm-plan-tasks` no card-filho promovido.

## Requisitos & critérios de aceite

### 1. Lista, busca, paginação e toggle (Gestão) — Fase A
- **Dado** papel `gestao` autenticado em `/cadastros/pacientes`
- **Quando** abre a lista
- **Então** vê até 20 pacientes por página (paginação no cliente sobre o resultado da API, padrão de profissionais), com avatar (foto via proxy autenticado ou iniciais), nome, CPF formatado, nascimento/idade, contato, convênio/CNS e Status (`Ativo` verde / `Inativo` cinza)
- **E** a lista traz **todos** por padrão; filtro opcional `situacao=ativo|inativo`
- **E** busca por nome, CPF, CNS ou e-mail (insensível a acento e caixa) com **Buscar** e **Limpar** (`q` trim; >200 caracteres → 400)
- **E** o toggle exige diálogo de confirmação; `PATCH /pacientes/:id/situacao` com `{ situacao, motivo? }`; motivo opcional — se vazio na desativação, API grava padrão `"Desativado pela gestão"`; reativação limpa motivo/`inativado_*`; auditoria gravada

### 2. Cadastro e edição — Fase A
- **Dado** `/cadastros/pacientes/novo` ou `/cadastros/pacientes/[id]`
- **Quando** salva a ficha
- **Então** valida `corpoPaciente` (Zod): obrigatórios = nome, nascimento (calendário ≤ hoje SP), CPF (dígitos verificadores), telefone (10–11), e-mail, logradouro, número, bairro, município; opcionais = sexo (`feminino|masculino|outro`), tipo sanguíneo (A+/A-/…/O-), CNS (15 dígitos), CEP (8), complemento, UF, `unidadeId` (UUID de `unidade` existente)
- **E** CPF, e-mail e CNS (quando preenchido) únicos → 409 com mensagem clara
- **E** o corpo vai em JSON (`POST /pacientes`, `PATCH /pacientes/:id`); foto **não** vai no mesmo request
- **E** foto opcional via `POST /pacientes/:id/foto` (campo multipart `foto`, JPEG/PNG/WebP ≤ 5 MB, MinIO balde `fotos`, prefixo `paciente/`); `DELETE /pacientes/:id/foto`; `GET /pacientes/:id/foto` exige `exigirGestao` (Bearer), cache privado — igual ao profissional
- **E** checkbox “Criar acesso” no create: se marcado, API cria conta `cidadao` + `usuario` vinculado e devolve `senhaTemporaria` uma vez (gerada no servidor, padrão `senhaTemporaria()` do profissional)
- **E** na ficha, botão “Gerar senha temporária” (`POST /pacientes/:id/senha-temporaria`) cria conta se ainda não houver ou reemite senha
- **E** origem do registro criado pela gestão = `equipe`; situação inicial = `ativo`
- **E** CEP preenche endereço via ViaCEP (mesmo padrão dos profissionais); auditoria em criar/atualizar/foto/situação

### 3. Ficha, 404 vs rede, Convênio e Resumo clínico (Gestão) — Fase A
- **Dado** `/cadastros/pacientes/[id]`
- **Quando** o id não existe → `"Paciente não encontrado."` + botão `"Voltar para a lista"`
- **Quando** falha de rede/5xx → `"Não foi possível carregar os dados do paciente. Tente novamente."` + `"Tentar novamente"`
- **E** seção Convênio: sem registro → `"Nenhum convênio registrado."` + `"Registrar Convênio"`; com registro → plano, número da carteira, titular (`"O próprio"` se vazio), validade `DD/MM/AAAA`, Ativo/Inativo; formulário inline `PUT /pacientes/:id/convenio` (`corpoConvenioPaciente`)
- **E** seção Resumo Clínico: **somente leitura** dos sinais vitais mais recentes, alergias, medicamentos e eventos; se vazio, botão `"Carregar dados de demonstração"` → `POST /pacientes/:id/prontuario/demo` (idempotente). Sem CRUD clínico nesta feature

### 4. App do Paciente — Resumo Clínico — Fase B
- **Dado** `apps/paciente` em `http://localhost:3011`
- **Quando** sem token `todasaude.paciente.token` → landing clara + CTA `/entrar`
- **Quando** autenticado (papel `cidadao`) → `GET /v1/paciente` devolve o resumo/prontuário completo da pessoa vinculada
- **E** `POST /v1/paciente/demo` idempotente para `"Carregar dados de demonstração"` quando ainda não há registros clínicos
- **E** cabeçalho demográfico com **iniciais** (sem foto do cidadão nesta feature): nome, idade, sexo, CPF, nascimento formatado, tipo sanguíneo, CNS
- **E** cartão de contato/convênio; grade de vitais atuais (PA, FC, temperatura, peso, SpO₂, FR)
- **E** 4 gráficos SVG nativos (sem Recharts/Convex): PA sistólica/diastólica; FC; temperatura + SpO₂ (eixos duplos); peso em área — tooltips e legenda minimalista neutra
- **E** condições/diagnósticos ativos, medicamentos, alergias com severidade (`leve` verde / `moderada` amarelo / `grave` vermelho), histórico familiar, timeline reversa (`consulta|exame|cirurgia|emergencia|procedimento`)
- **E** semente `./dev.sh seed pacientes`: ≥35 pacientes variados para a gestão + conta `paciente`/`paciente` com prontuário completo

## Premissas medidas

| Premissa | Prova (2026-12-17, ambiente local / checkout `dev`) | Resultado |
| --- | --- | --- |
| Tabela `paciente` já existe com CPF/e-mail únicos, `situacao`, `foto_chave`, endereço NOT NULL em logradouro/número/bairro/município | `docker exec … psql \d paciente` + `services/api/migrations/001_cadastro_acesso.sql` | Confirmado; telefone/nome/nascimento NOT NULL |
| Colunas `sexo`, `cep`, `complemento`, `uf`, `criado_em` e tabelas clínicas **não** estão no SQL versionado da `dev` limpa; no Postgres local já aparecem por WIP aplicado como `007_paciente_prontuario.sql` | `ls …/db/007*` na `dev` → só `007_conselho_opcional.sql`; `\d paciente` local já tem as colunas; `schema_migracao` lista os dois `007_*` | Migration nova deve ser **`008_paciente_prontuario.sql`** (idempotente `IF NOT EXISTS`); ambientes que já aplicaram o nome antigo não reaplicam pelo nome — o SQL idempotente cobre o schema |
| `/cadastros/pacientes` na `dev` é placeholder | `apps/gestao/.../pacientes/page.tsx` (12 linhas, `TelaEspera`) | Confirmado |
| `apps/paciente` na `dev` não tem resumo clínico | `app/page.tsx` só título + `Status` | Confirmado |
| Token do app: `todasaude.paciente.token` + login em `/entrar` | `apps/paciente/app/entrar/page.tsx:5` | Confirmado |
| Foto de profissional exige `exigirGestao` | `services/api/src/profissionais/foto.ts` (`lerFotoProfissional`) | Confirmado — padrão a copiar |
| Há `senhaTemporaria()` e `criarUsuario` nas portas de auth | `profissionais/criar.ts` | Confirmado — reutilizar |
| Existem unidades para o select opcional | `select count(*) from unidade` → 45 | Confirmado |
| Cadastro do cidadão já usa prefixo `/v1/eu/…` | `GET v1/eu/cadastro` em `eu.controller.ts:41` | Confirmado; prontuário do cidadão nesta spec fica em **`/v1/paciente`**, deliberadamente separado de `/v1/eu` |
| `#28` aberto no Backlog com overlap de inativar na gestão | `gh issue view 28` | Confirmado; escopo do #28 será reduzido após merge (nota na spec / card) |

## Technical Overview
Épico em duas fases. Fase A evolui o schema (008), expõe CRUD REST de pacientes para a gestão (padrão profissional: JSON + foto separada + senha temporária), e entrega lista/ficha/convênio/resumo só-leitura na Administração. Fase B entrega o painel Resumo Clínico no `apps/paciente` consumindo `GET /v1/paciente`, com gráficos SVG nativos e semente demo. Dados clínicos não têm CRUD de produção — só leitura e semente demo idempotente.

## Implementation Details

### Banco — `services/api/db/008_paciente_prontuario.sql`
- `ALTER TABLE paciente ADD COLUMN IF NOT EXISTS` para `sexo`, `cep`, `complemento`, `uf`, `criado_em`
- Tabelas `IF NOT EXISTS` com FK `paciente_id … on delete cascade`: `paciente_convenio` (unique paciente_id), `paciente_sinal_vital`, `paciente_registro_clinico` (`consulta|cirurgia|exame|emergencia`), `paciente_medicamento`, `paciente_alergia` (`leve|moderada|grave`), `paciente_historico_familiar`, `paciente_procedimento`
- Checks e índices como no rascunho WIP (vitais com faixas; índice `(paciente_id, medido_em desc)`)

### Contratos — `packages/contracts/src/paciente.ts`
- `corpoPaciente` (sem `loginAcesso`/`senhaAcesso` em texto; flag `criarAcesso?: boolean` só no create via body JSON)
- `corpoConvenioPaciente`, `corpoSituacaoPaciente` (motivo opcional)
- Tipos de resposta: `Paciente`, `ConvenioPaciente`, `ProntuarioPaciente` (+ subtipos clínicos)

### API — `services/api/src/pacientes/`
- Padrão: service + controller + MinIO (`paciente/`) + testes strip-types
- Rotas gestão (`exigirGestao`, exceto onde indicado):
  - `GET /pacientes?q=&situacao=`
  - `POST /pacientes` → opcionalmente `{ …, criarAcesso: true }` e resposta inclui `senhaTemporaria`
  - `GET|PATCH /pacientes/:id`
  - `PATCH /pacientes/:id/situacao`
  - `PUT /pacientes/:id/convenio`
  - `POST|DELETE|GET /pacientes/:id/foto` (multipart campo `foto`; GET autenticado)
  - `POST /pacientes/:id/senha-temporaria`
  - `GET /pacientes/:id/prontuario` · `POST /pacientes/:id/prontuario/demo`
- Rotas cidadão (token Bearer, papel `cidadao`, paciente vinculado):
  - `GET /v1/paciente` · `POST /v1/paciente/demo`

### Gestão — `apps/gestao/app/cadastros/pacientes/`
- `page.tsx` lista (20/página cliente, busca, filtro situação, toggle+diálogo, avatar via fetch+Bearer→blob URL)
- `novo/page.tsx` + `[id]/page.tsx` formulário JSON + upload foto separado; create mostra senha temporária quando houver
- Convênio inline + resumo clínico leitura + botão demo
- Reutilizar ViaCEP, padrões visuais de unidades/profissionais (`Card`, `Table`, `Badge`)

### App paciente — `apps/paciente`
- Home autenticada = Resumo Clínico; deslogado = CTA `/entrar`
- Iniciais no lugar da foto; SVG charts locais
- Cliente chama `GET/POST /v1/paciente` com o token de `todasaude.paciente.token`

### Semente — `dev/semente/pacientes.mjs`
- Integrar em `./dev.sh seed […|pacientes]`
- Fase A: pacientes variados (≥35) para paginação/filtros
- Fase B: conta `paciente`/`paciente` + prontuário completo

### WIP existente
A worktree já contém rascunho (~4,5k linhas) alinhado em parte a esta spec. O implementador **ajusta** o WIP às decisões (renomear migration → 008, JSON+foto separada, senha temporária, auth na foto, rotas `/v1/paciente`, remover FormData/`senhaAcesso` digitada). Não é licença para divergir da spec.

## File Change Summary
| Arquivo | Mudança |
| --- | --- |
| `services/api/db/008_paciente_prontuario.sql` | criar (não usar `007_…`) |
| `packages/contracts/src/paciente.ts` + `index.ts` | criar/exportar |
| `packages/api-client/src/pacientes.ts` + `index.ts` | criar/exportar |
| `services/api/src/pacientes/**` | criar módulo |
| `services/api/src/app.module.ts`, `main.ts` | registrar |
| `services/api/test/pacientes.test.ts` | suíte |
| `apps/gestao/app/cadastros/pacientes/**` | lista, novo, `[id]`, helpers |
| `apps/paciente/app/**` | resumo clínico (Fase B) |
| `dev/semente/pacientes.mjs` + `dev.sh` | semente |
| `planning/70-pacientes-gestao-e-resumo/spec.md` | este contrato |

## Migrations & compatibilidade
- Migration **aditiva** `008_paciente_prontuario.sql`, expand/contract: só expand nesta entrega
- `IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` para não quebrar ambientes que já rodaram o WIP como `007_paciente_prontuario.sql`
- Não destructiva; não mexe em `007_conselho_opcional.sql`
- `unidade_id` continua sem FK formal (como hoje); validar existência na API

## Rollback
- Reverter o deploy da API/apps remove as rotas e telas
- Schema: manter tabelas/colunas (dados clínicos podem existir); rollback destrutivo de DROP **não** faz parte desta entrega
- Contas `cidadao` criadas permanecem; operador pode inativar pela gestão

## Verificação pós-deploy
- `select nome from schema_migracao where nome = '008_paciente_prontuario.sql'`
- `select count(*) from information_schema.tables where table_name like 'paciente_%'`
- Smoke: login gestão → lista pacientes; login `paciente` → `GET /v1/paciente` 200

## Plano de testes
| Critério | Onde | Casos |
| --- | --- | --- |
| 1 Lista/busca/toggle | `services/api/test/pacientes.test.ts` + smoke gestão | busca sem acento; `q` >200 → 400; situacao inválida → 400; PATCH situacao com/sem motivo; auditoria; listagem sem auth → 401/403 |
| 2 Cadastro/foto/acesso | idem + contratos | CPF inválido; unicidade CPF/e-mail/CNS; foto >5MB/tipo inválido; GET foto sem token → 401/403; create com `criarAcesso` devolve senha; senha-temporária na ficha |
| 3 Ficha/convênio/demo | idem + UI | 404 mensagem fixa; PUT convenio; POST demo idempotente (segunda chamada não duplica vitais) |
| 4 App paciente | `pacientes.test.ts` (`/v1/paciente`) + smoke `3011` | sem token → 401; papel não cidadao → 403; GET resumo shape; POST demo; semente `paciente`/`paciente` |

Comando base API: `cd services/api && node --experimental-strip-types --test test/pacientes.test.ts` (a partir da raiz do repo quando os imports de CSV/migração exigirem).

## Technical Decisions
1. **Épico em 2 fases** (Gestão+API primeiro; App paciente depois) — teto 6–8 tasks por card-filho
2. **Toggle de status na Fase A**; #28 reduzido a cancelar conta do cidadão
3. **Dados clínicos: só leitura + demo** — sem CRUD clínico
4. **Senha temporária gerada** (não digitada pela gestão), no create e na ficha
5. **Motivo de inativação opcional** com default `"Desativado pela gestão"`
6. **Lista: todos por padrão** + filtro opcional de situação
7. **CRUD JSON + foto separada** (padrão profissional); campo multipart `foto`
8. **GET foto exige gestão**; app do paciente usa **iniciais**
9. **Rotas do cidadão:** `GET /v1/paciente` e `POST /v1/paciente/demo` (não `/v1/eu/…`)
10. **Migration `008_…`** por colisão com `007_conselho_opcional.sql`
11. **Gráficos SVG nativos** — sem Recharts/Convex (decisão do cofre)
12. **Paginação 20 no cliente** sobre lista completa da API (padrão profissionais)
13. **Foto do paciente até 5 MB** (critério do card) — deliberadamente acima do limite de 2 MB do profissional (`LIMITE_FOTO` em `profissionais/foto.ts`); documentar no código do paciente como constante própria
14. **`GET /pacientes` devolve resumo de lista** (sem prontuário clínico embutido); ficha completa em `GET /pacientes/:id`; clínico em `GET /pacientes/:id/prontuario` / `GET /v1/paciente`
15. **Conflito de e-mail com `usuario` existente** ao criar acesso → 409 `"E-mail já possui conta de usuário vinculada."`

## Coding Standards
- NestJS 11 + strip-types nos testes (sem decorators/parameter properties nos módulos importados pelos testes)
- Zod em `packages/contracts`; cliente em `packages/api-client`
- Mensagens de erro em pt-BR estáveis (as citadas nos critérios)
- Não inventar CRUD clínico, Convex, Recharts, foto pública ou FormData no create/update
- Seguir padrões visuais/UX já usados em profissionais e unidades
