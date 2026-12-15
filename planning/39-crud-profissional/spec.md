# Completar o CRUD do profissional na administração — Spec

## References

- Card: [#39](https://github.com/edi2117/toda-saude/issues/39) — repo `edi2117/health_promotion`
- Ficha curta: [#12](https://github.com/edi2117/toda-saude/issues/13) e `planning/12-criar-profissional-cbo/spec.md`
- Cadastros: `../../../documentos/ESPECIFICACAO-CADASTROS.md` seção 4

## Execution

- Repo: `edi2117/health_promotion` (working dir `toda-saude-municipal-ia/`; o Git do código é `origin` = `edi2117/toda-saude`)
- Base branch: `main`. Não existe `dev`. Commit medido: `origin/main` `cbdc573`.
- Feature branch: `feat/39-crud-profissional`, saindo de `origin/main`, não de `feat/12-criar-profissional-cbo`.
- Tasks, nesta ordem, e nenhuma outra: `tasks/1-tela-administracao.md` cria a tela de administração e troca o nome visível Gestão por Administração. `tasks/2-profissionais.md` implementa só o profissional e contém os prints das três telas. Pacientes, campanhas, protocolos e unidades não têm task.

## Requisitos & critérios de aceite

Papel e conselho continuam derivados do CBO. O cliente não envia `papel` nem `conselho`. Equipe, microárea, situação e a trava de quem não é `gestao` não mudam de regra. Nome da mãe e RQE ficam de fora: a tela aprovada em 13 dez 2026 não tem os dois, e o card passa a dizer o mesmo. A senha temporária continua a da edi2117/toda-saude#13: uma revelação depois do POST e o botão de nova senha na edição enquanto a situação é `convite_pendente`.

1. Dado um token `gestao`, quando cria, abre ou edita o profissional com a ficha abaixo, então a resposta traz a ficha já normalizada e um GET seguinte devolve essa mesma ficha. Normalizada quer dizer: dígitos só em CPF, CNS, telefone, CEP, CNES e CNPJ; texto aparado; `complemento` e `etnia` vazios voltam `""`; CNES ou CNPJ ausente ou `""` volta `null`, e o outro volta com dígitos. A criação continua com `situacao: "convite_pendente"` e `senhaTemporaria`, e o GET não traz `senhaTemporaria`.
   - Identificação: `nome`, `cpf` (11 dígitos com os dois verificadores), `cns` (15 dígitos), `nascimento` (`AAAA-MM-DD`, não posterior a hoje em `America/Sao_Paulo`), `sexo` (`feminino` ou `masculino`), `cor` (`branca`, `preta`, `parda`, `amarela` ou `indigena`), `etnia` (obrigatória só quando `cor` é `indigena`; senão string vazia), `naturalidade`, `nacionalidade`, `escolaridade` (`fundamental_incompleto`, `fundamental_completo`, `medio_incompleto`, `medio_completo`, `superior_incompleto`, `superior_completo`, `especializacao`, `mestrado` ou `doutorado`).
   - Contato e endereço: `email`, `telefone` (10 ou 11 dígitos), `cep` (8 dígitos), `logradouro`, `numero`, `complemento` (pode ser vazio), `bairro`, `municipio`, `uf` (a mesma lista de UF já usada no conselho).
   - Classe: `numeroConselho`, `ufConselho`, `cbo`, `conselho` derivado. O check do conselho aceita `CRM`, `COREN`, `CRO`, `CREFITO`, `CRFa`, `CRP`, `CRN` e `CRF`.
   - Vínculo, um só: `cnes` (7 dígitos) ou `cnpj` (14 dígitos), pelo menos um; `tipoVinculo` (`autonomo`, `clt`, `socio`, `cooperado`, `estatutario` ou `residente`); `cargaHoraria` inteiro de 0 a 66. Unidade, equipe e microárea continuam obrigatórias como hoje.
2. Dado o mesmo token, quando o corpo viola uma regra da tabela de erros, então a resposta é 400 com aquela `mensagem` e nada é gravado. CPF repetido em `profissional` é 409 `CPF já cadastrado.` CNS repetido em `profissional` é 409 `CNS já cadastrado.` Os dois 409 valem na checagem anterior a `criarUsuario` e também quando o PostgreSQL responde `23505` em `profissional_cpf_key` ou `profissional_cns_key`, no POST e no PATCH. Carga acima de 66 é 400 `Carga horária acima de 66 horas.` E-mail repetido e número de conselho repetido continuam 409 como na edi2117/toda-saude#13.
3. Dado o profissional que já existe antes desta migração (`cpf` nulo), quando `gestao` o abre, então os campos novos vêm `null`. Quando o edita com a ficha do critério 1, então o GET seguinte devolve a ficha nova. Token sem `gestao` continua 403 `Sem permissão para cadastrar profissional.`
4. Dado o mesmo token, quando lista os profissionais, então cada item traz só `id`, `nome`, `email`, `cbo`, `papel`, `conselho`, `numeroConselho`, `ufConselho`, `unidade`, `equipe`, `microarea` e `situacao`. O JSON da lista não tem `cpf`, `cns`, `nascimento`, `sexo`, `cor`, `etnia`, `naturalidade`, `nacionalidade`, `escolaridade`, `telefone`, `cep`, `logradouro`, `numero`, `complemento`, `bairro`, `municipio`, `uf`, `cnes`, `cnpj`, `tipoVinculo` nem `cargaHoraria`. Esses campos só saem no GET por id, no POST e no PATCH. Na tela, Novo grava a ficha do critério 1 e a edição reabre esses campos; carga 67 mostra `Carga horária acima de 66 horas.` e a lista não ganha linha.

### Mensagens de 400

| Situação | `mensagem` |
| --- | --- |
| CPF ausente, tamanho errado, dígitos iguais ou verificador errado | `CPF inválido.` |
| CNS que não tem 15 dígitos | `CNS inválido.` |
| Nascimento ausente | `Preencha Data de nascimento.` |
| Nascimento que não é data, ou posterior a hoje em `America/Sao_Paulo` | `Data de nascimento inválida.` |
| Sexo fora do par | `Sexo inválido.` |
| Cor fora da lista | `Cor inválida.` |
| Etnia vazia com cor `indigena` | `Preencha Etnia.` |
| Etnia preenchida com outra cor | `Etnia só vale para cor indígena.` |
| Escolaridade fora da lista | `Escolaridade inválida.` |
| Telefone que não tem 10 ou 11 dígitos | `Telefone inválido.` |
| CEP que não tem 8 dígitos | `CEP inválido.` |
| UF do endereço fora da lista | `UF inválida.` |
| CNES que não tem 7 dígitos | `CNES inválido.` |
| CNPJ que não tem 14 dígitos | `CNPJ inválido.` |
| CNES e CNPJ ambos vazios | `Preencha CNES ou CNPJ.` |
| Tipo de vínculo fora da lista | `Tipo de vínculo inválido.` |
| Carga ausente ou que não é inteiro de 0 a 66, exceto o caso acima de 66 | `Carga horária inválida.` |
| Carga inteira maior que 66 | `Carga horária acima de 66 horas.` |
| Naturalidade ou nacionalidade vazios | `Preencha Naturalidade.` / `Preencha Nacionalidade.` |
| Logradouro, número do endereço, bairro ou município vazios | `Preencha Logradouro.` / `Preencha Número.` / `Preencha Bairro.` / `Preencha Município.` |

Texto obrigatório segue o helper `texto` já usado em `corpoProfissional`: trim, mínimo 1, máximo do campo. Máximos: `naturalidade` 120, `nacionalidade` 80, `etnia` 80, `logradouro` 200, `numero` 20, `complemento` 120, `bairro` 120, `municipio` 120. `complemento` e `etnia` (quando a cor não é indígena) aceitam vazio e gravam `""`. O corpo não tem `nomeMae` nem `rqe`. CPF, CNS, telefone, CEP, CNES e CNPJ são gravados só com dígitos; máscara na entrada é descartada. `cargaHoraria` é número JSON, não string. A data de hoje é o calendário de `America/Sao_Paulo` no instante do pedido, no formato `AAAA-MM-DD`. A conta usa `Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts` e monta `year-month-day`. Sem biblioteca nova e sem `TZ` na imagem. CNES e CNPJ usam `superRefine`: os dois vazios são um erro só, `Preencha CNES ou CNPJ.`

`numeroConselho` continua sendo o único número de classe. O card chamou esse mesmo número de registro profissional, número de inscrição e número do conselho. A resposta não ganha outras chaves para ele. `ufConselho` é o estado do conselho.

## Premissas medidas

- `git branch -a` em 9 dez 2026 não tem `dev`. `origin/main` é `cbdc573`. A branch de trabalho desta sessão é `feat/12-criar-profissional-cbo` (`91fbd9f`), que move arquivos de `services/api/src/profissionais/` em relação à `main`. A spec nomeia os caminhos da `main`.
- `git show origin/main:apps/gestao/app/cadastros/profissionais/formulario.tsx`: `corpoVazio` nas linhas 10–18 pede nome, e-mail, CBO, número e UF do conselho, unidade, equipe e microárea. Papel e conselho são só leitura nas linhas 104–108.
- `git show origin/main:packages/contracts/src/profissional.ts`: `corpoProfissional` nas linhas 44–71 tem só esses campos.
- `git show origin/main:services/api/db/001_profissional.sql`: a tabela `profissional` nas linhas 9–20 tem as colunas atuais e o check de conselho sem `CRF`. O arquivo é o único em `services/api/db/` na `main`.
- `git show origin/main:services/api/src/db/migrate.ts`: `migrar` volta nas linhas 50–51 quando `001_profissional.sql` já está em `schema_migracao` e não lê outro SQL.
- `git ls-tree -r --name-only origin/main -- services/api/src/profissionais`: `catalogo.ts`, `cbo.ts`, `cbos.controller.ts`, `criar.ts`, `profissionais.controller.ts`, `profissionais.service.ts`. Não há a pasta `adaptadores/` da branch `feat/12`.
- `git show origin/main:services/api/src/db/pool.ts` linha 7 devolve `new Pool({ connectionString })`, sem parser de data. O `pg` converte coluna `date` em `Date` do JavaScript.
- `git show origin/main:services/api/src/profissionais/profissionais.service.ts` linhas 180–181: no PATCH, qualquer `23505` que não seja `usuario_email_key` vira `Número de conselho já cadastrado.`
- `git show origin/main:services/api/src/profissionais/criar.ts` linhas 127–138: qualquer erro do insert apaga o login e responde 502 `Não foi possível criar o login.`
- `git show origin/main:apps/gestao/app/cadastros/profissionais/[id]/page.tsx` linhas 51–60: `setValor` copia só as oito chaves atuais. Linhas 140–144 mostram a senha uma vez (`Esta senha não aparece de novo.`). Linhas 157–163 mostram o botão `Nova senha temporária` quando `situacao` é `convite_pendente`.
- `git show origin/main:apps/gestao/app/cadastros/profissionais/novo/page.tsx` linhas 94–101: depois do POST a tela mostra `senhaTemporaria` uma vez e a frase `Esta senha não aparece de novo.`
- `git show origin/main:services/api/src/profissionais/profissionais.service.ts` linhas 43–69: `listarProfissionais` e `obterProfissional` usam a mesma `CONSULTA`. `apps/gestao/app/cadastros/profissionais/page.tsx` linhas 31 e 55–61 guardam o JSON inteiro e a tabela mostra nome, e-mail, CBO, papel, conselho, unidade e situação.
- `git show origin/main:services/api/src/profissionais/criar.ts` linhas 67–97: e-mail e conselho são checados antes de `criarUsuario`. O insert do profissional está nas linhas 109–125, depois do login no Keycloak.
- `git show origin/main:apps/gestao/app/layout.tsx` linhas 8–11: o `body` envolve toda página num `div` de margem 24 e `maxWidth` 640. Medido nesta sessão em 13 dez 2026, `origin/main` `cbdc573`.
- `git show origin/main:services/api/test/profissionais.test.ts` linhas 23–32 definem `fichaValida` sem a ficha nova. A linha 90 faz `corpoProfissional.parse` em cima dela.
- `docker exec arq-postgres psql -U todasaude -d todasaude` em 9 dez 2026: `schema_migracao` tem `001_cadastro_acesso.sql` e `001_profissional.sql`. `profissional` tem 1 linha, `conselho = CRM`, `cbo = 225130`, `papel = medicina`, e as 10 colunas atuais. A constraint medida é `profissional_conselho_check`. Não há container `todasaude-postgres`.
- `cadastros/cbo-cabergs-tiss-2021.csv` não tem código `2234`. Nenhum CBO do CSV deriva `CRF`. `223810` continua `CRFa` em `services/api/src/profissionais/cbo.ts` linhas 12 e 6–15 na cópia da `main` (`git show origin/main:services/api/src/profissionais/cbo.ts`).
- Em 13 dez 2026, `apps/gestao/app/page.tsx` linha 6 é `<h1>Gestão</h1>` e a linha 7 é a frase "Painel, mapa e campanha. Nenhuma rota recebe identificador de cidadão." `apps/gestao/app/layout.tsx` linha 2 é `title: "Toda Saúde — Gestão"`. `apps/gestao/package.json` só declara o script `dev`. O card 39 não tem comentário `gm:fase`.
- Em 13 dez 2026, `git show origin/main:services/api/src/main.ts` linha 11 chama `migrar` uma vez antes do `listen`. `migrate.ts` linhas 50–51 voltam quando o `001` já está registrado. `criar.ts` linhas 133–138 engolem a falha de `apagarUsuario` e respondem 502.
- Em 13 dez 2026, `HEAD` `4f62c75` da `feat/39-crud-profissional`: `apps/gestao/app/layout.tsx` importa `ShellAdministracao` e exporta `metadata`, sem `"use client"`. `apps/gestao/app/cadastros/pacientes/shell-administracao.tsx` linha 1 é `"use client"`. Antes desta rodada, `tasks/2-profissionais.md` cobria os critérios 1, 2 e 3 e omitia o teste `a lista não devolve a ficha civil`.

## Technical Overview

A mesma ficha de `profissional` ganha identificação civil, contato, endereço e um vínculo. Não ganha nome da mãe nem RQE. Não nasce tabela de vínculo. A migração é um segundo arquivo, aditivo e anulável, porque já existe uma linha. A API exige os campos novos em todo POST e PATCH. O GET da linha antiga devolve `null` nesses campos até alguém editar. Conselho e papel seguem o CBO. `CRF` entra no check; a derivação atual não o produz.

## Implementation Details

### Migração

Não editar `001_profissional.sql`. Criar `services/api/db/002_profissional_ficha.sql`. `main.ts` chama `migrar` uma vez, na linha 11 de `origin/main`, e só então escuta. A primeira chamada grava o `002` antes de voltar, nos dois bancos:

- Sem `001_profissional.sql` em `schema_migracao`: corre o bloco atual do `001` (SQL, 83 CBOs, insert do nome) e, depois do commit, aplica o `002` numa segunda transação.
- Com o `001` já registrado e sem o `002`: não volta na linha 51. Aplica só o `002`. Não relê o CSV e não reexecuta o `001`. Tirar o `return` e deixar o fluxo cair no `create table cbo` das linhas 61–68 requebra a API.

O `002` usa a mesma disciplina do `001`: begin, SQL, insert do nome, commit; erro dá rollback e não grava o nome. A segunda chamada de `migrar` não reexecuta nenhum dos dois.

O SQL acrescenta colunas anuláveis, sem default:

- `cpf text`, `cns text`, `nascimento date`, `sexo text`, `cor text`, `etnia text`, `naturalidade text`, `nacionalidade text`, `escolaridade text`
- `telefone text`, `cep text`, `logradouro text`, `numero text`, `complemento text`, `bairro text`, `municipio text`, `uf text`
- `cnes text`, `cnpj text`, `tipo_vinculo text`, `carga_horaria integer`

Checks, todos permitindo nulo:

- `cpf ~ '^[0-9]{11}$'`, `cns ~ '^[0-9]{15}$'`, `telefone ~ '^[0-9]{10,11}$'`, `cep ~ '^[0-9]{8}$'`, `cnes ~ '^[0-9]{7}$'`, `cnpj ~ '^[0-9]{14}$'`
- `sexo in ('feminino', 'masculino')`
- `cor in ('branca', 'preta', 'parda', 'amarela', 'indigena')`
- `escolaridade` na lista do critério 1
- `tipo_vinculo` na lista do critério 1
- `uf` na mesma lista de 27 siglas de `uf_conselho`
- `carga_horaria between 0 and 66`

`unique (cpf)` e `unique (cns)`. Vários nulos continuam válidos no PostgreSQL. Trocar `profissional_conselho_check` para incluir `CRF` e manter `CRFa`. A linha CRM existente continua válida.

### Contrato e API

Estender `corpoProfissional` em `packages/contracts/src/profissional.ts` e os tipos `CorpoProfissional` e `FichaProfissional` em `packages/api-client/src/profissionais.ts` com as chaves do critério 1, em camelCase. O mesmo arquivo ganha `ResumoProfissional`, só com as chaves do critério 4. `listarProfissionais` devolve `ResumoProfissional[]`. `obter`, o POST e o PATCH devolvem `FichaProfissional`. `cargaHoraria` é `z.number().int()`. As demais regras de 400 ficam no Zod, com as mensagens da tabela. `cnes` e `cnpj` podem vir ausentes ou `""`; depois da normalização, pelo menos um tem dígitos.

Em `services/api/src/profissionais/criar.ts` e `profissionais.service.ts` (caminhos da `main`):

- O `insert` e o `update` gravam as colunas novas. `cnes` ou `cnpj` ausente ou `""` grava `null`, não `""`. O outro grava só os dígitos.
- A lista deixa de usar a `CONSULTA` única das linhas 43–49. `listarProfissionais` seleciona só as colunas do critério 4. `obterProfissional` e a resposta de criar e de atualizar usam outra seleção, com `to_char(p.nascimento, 'YYYY-MM-DD') as nascimento`. Não ler a coluna `date` crua: o pool da `main` não tem parser, e o `pg` devolveria um `Date`. `fichaDe` da ficha completa repassa essa string, ou `null` quando o banco é nulo. As outras chaves novas seguem a coluna: nulo sai `null`, string vazia sai `""`. O resumo da lista não chama essa `fichaDe`.
- `diferencas` inclui cada campo novo, exceto `cpf` e `cns`, e compara string com string. `cargaHoraria` compara `String(inteiro)`. Nulo no banco segue `null` em `valor_anterior`; `gravarAuditoria` já grava `null`. Não converter nulo em `""`. CPF e CNS não entram em `valor_anterior` nem em `valor_novo`.
- A criação continua com um único insert de auditoria `acao = 'criar'` e `campo` nulo.
- CPF e CNS repetidos são conferidos no próprio `profissional`, com os dígitos já normalizados, e respondem 409. Em `criar.ts` essa conferência fica junto da de e-mail e da de conselho, nas linhas 67–81, antes de `senhaTemporaria` e de `criarUsuario` na linha 83. Um 409 nesse ponto não cria login no Keycloak. Não consultar `paciente`.
- Se o insert do POST ainda assim receber `23505`, desfazer a transação, apagar o login recém-criado e responder 409, não 502. `profissional_cpf_key` → `CPF já cadastrado.` `profissional_cns_key` → `CNS já cadastrado.` `profissional_conselho_uf_conselho_numero_conselho_key` → `Número de conselho já cadastrado.` Outro erro do insert continua 502 `Não foi possível criar o login.`, como hoje nas linhas 127–138 de `criar.ts`. Se `apagarUsuario` lançar, a resposta continua 502 `Não foi possível criar o login.`: o 409 só sai depois que o login sumiu. Hoje as linhas 133–138 engolem essa falha e respondem 502.
- No PATCH, o `catch` que hoje mapeia qualquer unique restante para `Número de conselho já cadastrado.` (linhas 180–181 de `profissionais.service.ts`) passa a usar os três nomes acima. `usuario_email_key` fica como está.
- O corpo local `Corpo` em `criar.ts` passa a ter os campos novos. Papel e conselho enviados pelo cliente continuam descartados.
- `cargaHoraria` no Zod é `z.number` com `invalid_type_error` e `required_error` `Carga horária inválida.`, inteiro com a mesma mensagem. Inteiro maior que 66 usa `Carga horária acima de 66 horas.` Inteiro menor que 0 usa `Carga horária inválida.`

Rotas continuam `POST /profissionais`, `GET /profissionais`, `GET /profissionais/:id`, `PATCH /profissionais/:id`. Quem não é `gestao` não muda.

### Administração

A task 1 troca o nome visível e cria o menu. `apps/gestao/app/textos.ts` exporta `tituloHome` `"Administração"`, `fraseHome` `"Painel, mapa e campanha. Nenhuma rota recebe identificador de cidadão."` e `tituloDocumento` `"Toda Saúde — Administração"`. `page.tsx` usa os dois primeiros e não desenha o menu. `layout.tsx` usa o terceiro, importa `globals.css` e continua Server Component: exporta `metadata` e não ganha `"use client"`. O menu mora em `apps/gestao/app/cadastros/pacientes/shell-administracao.tsx` (`ShellAdministracao`, `"use client"` na linha 1), importado pelo layout em volta de `{children}`. Medido em 13 dez 2026 no `HEAD` `4f62c75`. A task 2 não move esse arquivo e não desenha outra sanfona. O papel do token continua `gestao`. A pasta `apps/gestao` não é renomeada.

O menu é o de `layout.html`, uma instância só, no layout. Home abre a página da home. Profissional, Pacientes, Campanhas, Protocolos e Unidades são sanfonas; abrir uma fecha as outras. O grupo cuja rota casa com o caminho atual começa aberto. Profissional > Lista e Novo apontam para `/cadastros/profissionais` e `/cadastros/profissionais/novo`, que a task 2 passa a desenhar como os prints, só o miolo. Lista e Novo dos outros quatro mostram o texto de espera que já está em `layout.html`, sem campo e sem gravação. Não há tela de ficha antiga.

### Tela

Os campos que já existem ficam na ordem atual, com o e-mail fora desse bloco. Os novos entram depois de microárea, nesta ordem: CPF, CNS, data de nascimento, sexo, cor, etnia, naturalidade, nacionalidade, escolaridade, e-mail, telefone, CEP, logradouro, número, complemento, bairro, município, UF, CNES, CNPJ, tipo de vínculo, carga horária semanal. Selects para sexo, cor, escolaridade, UF do endereço e tipo de vínculo. O rótulo visível do vínculo é Autônomo, CLT, Sócio/proprietário, Cooperado, Estatutário, Residente; o valor enviado é o slug. O formulário não mostra nome da mãe, RQE, papel nem conselho, e o corpo não traz `nomeMae` nem `rqe`. A resposta também não traz essas chaves. Situação continua só leitura na edição. A lista em `page.tsx` não ganha coluna e o estado dela guarda `ResumoProfissional`, não a ficha civil. A revelação única de `novo/page.tsx` linhas 94–101 permanece, com a mesma frase. O botão `Nova senha temporária` de `[id]/page.tsx` linhas 157–163 permanece enquanto a situação é `convite_pendente`. Os dois blocos passam a usar `.btn.primary` e o texto de 16px desta spec. Não nasce outra tela de senha.

Carga horária não passa pela função `texto`, que grava string. O estado desse campo é `number | string`. Se o texto do input casa `/^\d+$/`, guarda o número; qualquer outro texto, inclusive vazio, guarda a string. O submit envia esse valor. `corpoVazio.cargaHoraria` é `""`.

`apps/gestao/app/cadastros/profissionais/[id]/page.tsx` linhas 51–60 hoje copiam só oito chaves. O `setValor` passa a copiar todas. Onde o GET traz `null` em texto, CNES, CNPJ ou data, o campo fica `""`. `cargaHoraria` nula fica `""`. Sem isso a ficha antiga não abre no formulário e o tipo novo não compila. `novo/page.tsx` continua partindo de `corpoVazio`.

### Layout aprovado em 13 dez 2026

Eddie aprovou `planning/39-crud-profissional/layout.html` e, no mesmo dia, pediu o padrão de botão, campo e tipografia de `documentos/prototipo/site-publico.html#login`. A lista não ganha coluna. A página não rola: a barra fica no painel do formulário e da lista, para a troca de tela não deslocar o conteúdo. O menu é lateral. O primeiro item é Home e abre a home da administração: título "Administração" e a frase "Painel, mapa e campanha. Nenhuma rota recebe identificador de cidadão." A marca do menu e o `<title>` também dizem Administração. O papel do token e a pasta `apps/gestao` continuam `gestao`. Profissional, Pacientes, Campanhas, Protocolos e Unidades são grupos, cada um com o submenu Lista e Novo. Os cinco recolhem em sanfona, e abrir um fecha os outros. Só Profissional tem lista e ficha. Lista e Novo dos outros quatro mostram o texto de espera de `layout.html` e não ganham task. Os prints estão em `prints/`: `administracao-home.png`, `profissional-lista.png`, `profissional-novo.png`, `profissional-editar.png`. Não há tela nova de senha nem de ficha antiga. A revelação única depois do POST e o botão na edição ficam. Abrir um nome da lista continua na edição. O menu que os prints mostram em volta da lista, do novo e da edição é o layout, não uma cópia em cada página.

- A fonte é Inter, 16px, entrelinha 1.5, cor `#0f172a`, texto secundário `#334155`, fundo `#f8fafc`. O título da tela é 28px, entrelinha 1.15, espaçamento `-0.03em`. O título de bloco é o kicker do site: 12px, peso 750, caixa alta, espaçamento `0.06em`, cor `#0f766e`.
- O campo é o do login: rótulo em bloco, 16px, peso 700, margem `14px 0 6px`; input e select com largura total, altura mínima 44px, fundo branco, borda `#cbd5e1`, raio 10px e padding `10px 12px`. Foco visível com contorno de 3px `#0369a1`. Os campos continuam na grade de duas colunas; nome, CBO, unidade, escolaridade, e-mail e logradouro ocupam a linha inteira. A ordem de leitura continua a desta spec.
- Identificação começa no CPF e não tem nome da mãe. Contato e endereço começa no e-mail e termina na UF, sem RQE. Vínculo começa no CNES e termina na carga horária, sem papel e sem conselho.
- Situação, só na edição, fica só leitura, com fundo `#f1f5f9` e a mesma borda do campo. Salvar e Novo profissional são `.btn.primary`: teal `#0f766e`, texto branco, altura mínima 44px, padding `10px 16px`, raio 10px, peso 700. O botão `Nova senha temporária` usa `.btn.primary`. `.btn.ghost` fica no CSS (fundo branco, borda `#e2e8f0`) e esta tela não usa. O erro é 14px, cor `#9f1239`. Na lista, a situação que já existe vira selo: convite pendente no azul `#0369a1` sobre `#e0f2fe`, ativo no verde `#047857` sobre `#d1fae5`.

`apps/gestao/app/layout.tsx` deixa o estilo inline e passa a importar `apps/gestao/app/globals.css` com essas classes. Não copiar a tela do paciente. Não colocar `"use client"` nesse arquivo.

## File Change Summary

- `services/api/db/002_profissional_ficha.sql` — cria as colunas, os checks, as unicidades e troca o check do conselho.
- `services/api/src/db/migrate.ts` — a primeira chamada grava o `002`: junto com o `001` no banco vazio, e sozinho quando o `001` já está registrado.
- `packages/contracts/src/profissional.ts` — valida o corpo novo.
- `packages/api-client/src/profissionais.ts` — tipos da ficha, do resumo da lista e do corpo.
- `services/api/src/profissionais/cbo.ts` — o tipo `conselho` inclui `CRF`. Nenhuma função nova de derivação.
- `services/api/src/profissionais/criar.ts` — insert e resposta de criação com a ficha nova; 409 de CPF e CNS antes de `criarUsuario` e também no `23505`, no lugar do 502.
- `services/api/src/profissionais/profissionais.service.ts` — seleção da lista sem a ficha civil; seleção do GET por id com `to_char` da data; update, diferenças sem CPF e sem CNS, e o `23505` do PATCH separado por constraint.
- `apps/gestao/app/globals.css` — tipografia, campo e botão de `documentos/prototipo/site-publico.html#login`: Inter, rótulo de 16px, controle de 44px, `.btn.primary` e `.btn.ghost`.
- `apps/gestao/app/layout.tsx` — importa `globals.css` e `ShellAdministracao`, tira o estilo inline do body, e o `title` passa a `Toda Saúde — Administração`. Continua sem `"use client"`.
- `apps/gestao/app/cadastros/pacientes/shell-administracao.tsx` — a sanfona, já criada na task 1. A task 2 não move o arquivo.
- `apps/gestao/app/page.tsx` — o `h1` passa a Administração. A frase do painel permanece. Esta página não desenha o menu.
- `apps/gestao/app/textos.ts` — título da home, frase do painel e título do documento.
- `apps/gestao/test/administracao.test.ts` — prova esses três textos.
- `apps/gestao/app/cadastros/profissionais/formulario.tsx` — campos novos no formulário, na grade de duas colunas; carga horária fora de `texto`.
- `apps/gestao/app/cadastros/profissionais/[id]/page.tsx` — `setValor` copia a ficha nova e troca `null` por `""`.
- `services/api/test/profissionais.test.ts` — `fichaValida` (linhas 23–32 na `main`) ganha a ficha válida, e com ela os testes que fazem `parse` dessa constante; casos novos do plano de testes.

## Migrations & compatibilidade

Aditiva. Não reescreve `001` e não apaga a linha já gravada. Colunas anuláveis porque `select count(*) from profissional` devolveu 1 em 9 dez 2026. POST e PATCH novos exigem a ficha; a linha antiga abre com `null` até ser editada. Janela: o bootstrap deixa de voltar cedo e grava `002_profissional_ficha.sql`. Se o SQL falhar, a transação desfaz e a API não escuta, como o `001` já faz.

## Rollback

Parar a API. Voltar o código para `origin/main` `cbdc573`, que só conhece o `001`. Apagar a linha `002_profissional_ficha.sql` de `schema_migracao`. Dropar as colunas novas e recriar `profissional_conselho_check` sem `CRF`, com `CRFa`. Não subir de novo o binário desta feature: o boot chama `migrar` e reaplicaria o `002`. Não dropar `profissional`, `cbo`, `usuario` nem `001_profissional.sql`. Fichas editadas perdem os campos novos. CPF e CNS não estão na auditoria, então não há valor de documento para apagar lá. Não há dado de faturamento.

## Verificação pós-deploy

No banco `todasaude`:

```sql
select column_name from information_schema.columns
where table_name = 'profissional' and column_name in ('cpf', 'cns', 'cnes', 'cnpj', 'carga_horaria');
select pg_get_constraintdef(oid) from pg_constraint where conname = 'profissional_conselho_check';
select count(*) from schema_migracao where nome = '002_profissional_ficha.sql';
select count(*) from profissional where cpf is null;
```

As cinco colunas existem, o check cita `CRF` e `CRFa`, a contagem da versão é 1, e a linha anterior segue com `cpf` nulo até ser editada. O `POST /profissionais` usa a ficha válida do critério 1 com `cargaHoraria: 67` e o restante preenchido; a resposta é 400 `Carga horária acima de 66 horas.` e a contagem de `profissional` não sobe. Um corpo só com a carga não serve: o primeiro campo obrigatório ausente responderia antes.

## Plano de testes

Arquivo `services/api/test/profissionais.test.ts` da `main`. `fichaValida`, linhas 23–32, ganha a ficha válida do critério 1. Com isso seguem verdes `recusa nome vazio e CBO que não tem seis dígitos` e `descarta papel enviado pelo cliente` (linha 90). Os testes que criam ou editam (`cria o profissional com senha temporária e recusa duplicata`, `abre, edita, troca a senha e conclui o primeiro acesso`) usam essa ficha e afirmam os campos novos na resposta. `semeia 83 CBOs e a segunda migração não duplica` continua verde. Depois da primeira chamada, `schema_migracao` tem uma linha `002_profissional_ficha.sql`; a segunda chamada não duplica essa linha nem o `001`. O caso `a lista não devolve a ficha civil` entra no mesmo comando e cobre o critério 4. A task 2 não deixa esse caso nem o critério 4 fora do gate.

- `grava a ficha civil, o endereço e o vínculo` — critério 1. A resposta não tem `nomeMae` nem `rqe`. CBO `225130` grava `medicina` e `CRM`. GET por id não traz `senhaTemporaria`. `nascimento` volta `AAAA-MM-DD`, não um instante ISO. CNES `""` volta `null`. PATCH devolve a carga alterada e não grava auditoria de nascimento se a data não mudou. Trocar o CPF não grava `valor_anterior` nem `valor_novo` de `cpf`.
- `a lista não devolve a ficha civil` — critério 4. O GET da coleção, com dois profissionais, não contém as chaves civis do critério 4. O GET por id do mesmo registro contém `cpf`.
- `recusa cada mensagem da tabela de 400` — critério 2. Uma ficha válida, um campo alterado por linha da tabela, a `mensagem` daquela linha, e a contagem de `profissional` igual à de antes.
- `CPF e CNS repetidos respondem 409` — critério 2, na checagem prévia e num `23505` forçado no insert. O POST do `23505` apaga o login e não responde 502. O PATCH de CPF repetido não responde `Número de conselho já cadastrado.`
- `ficha sem os campos novos abre com nulo e aceita a ficha nova` — critério 3. O teste insere, com `keycloak_id` `teste-legado-1`, um `usuario` e um `profissional` só com as colunas do `001`, e apaga os dois no `finally`. O GET traz cada chave nova como `null`. O PATCH com a ficha do critério 1 e o GET seguinte devolvem essa ficha. Não usa a linha CRM que já está no banco.
- `a home se chama Administração` — task 1. `apps/gestao/test/administracao.test.ts` importa `textos.ts` com `node:test`, no estilo de `apps/paciente/test/inicio.test.ts`. Prova `tituloHome`, `fraseHome` e `tituloDocumento`. Comando, a partir de `toda-saude-municipal-ia`: `node --experimental-strip-types --test apps/gestao/test/administracao.test.ts`. O menu não tem teste de browser: o contrato visual é `prints/administracao-home.png`.
- `check do conselho aceita CRF e recusa sigla fora da lista` — na mesma transação que dá `rollback`, o teste insere o próprio `usuario` e `profissional` (CBO `225130`), `update` para `CRF` passa, `update` para `FOO` falha, e a linha CRM medida não entra. A derivação de `223810` continua `CRFa`. Nenhum código do CSV deriva `CRF`.

## Technical Decisions

- Um estabelecimento na própria ficha, não uma lista. O critério 3 do card devolve um CNES ou CNPJ, um tipo e uma carga. Equipe e microárea ficam.
- Registro profissional, número de inscrição e número do conselho são `numeroConselho`. Três chaves para o mesmo número obrigariam o implementador a inventar a diferença.
- `CRF` entra no check e no tipo. O CSV de 83 CBO não tem farmácia, então a API não grava `CRF` por criação. `CRFa` permanece por causa do `223810`.
- Sexo, cor, escolaridade e tipo de vínculo são listas fechadas, nos slugs desta spec. Etnia só existe para cor indígena.
- Colunas anuláveis por causa da linha já medida. A obrigatoriedade é da API, não do `NOT NULL`.
- CPF não é cruzado com `paciente`. A edi2117/toda-saude#39 não junta as fichas.
- A profundidade é a spec completa. As perguntas de vínculo e de profundidade não foram respondidas no formulário; estas decisões fecham o que o implementador não pode escolher.
- Em 13 dez 2026 Eddie pediu o padrão de botão, campo e tipografia de `documentos/prototipo/site-publico.html#login`: Inter 16px, rótulo 16px, controle de 44px com borda `#cbd5e1` e raio 10px, botão primário teal de 44px e botão ghost com borda. A grade de duas colunas e os três títulos de bloco continuam. No mesmo dia Eddie tirou da tela o nome da mãe, o RQE, o papel e o conselho, e passou o e-mail para o início de Contato e endereço. Nome da mãe e RQE também saem do corpo, da resposta e da migração: a tela aprovada não tem como preenchê-los.
- No mesmo dia Eddie pediu exatamente duas tasks. A primeira cria a tela de administração e troca o nome visível Gestão por Administração. A segunda é só o profissional e leva os prints. O papel `gestao` e a pasta `apps/gestao` não mudam de nome.
- O painel de 13 dez 2026 pediu a lista sem documento. A coleção deixa de reutilizar a ficha. O GET por id continua completo. Descartado: mascarar CPF na lista e ainda assim enviá-lo no JSON.
- A senha temporária não ganha tela nova. A revelação de `novo/page.tsx` e o botão de `[id]/page.tsx` ficam, porque o POST continua devolvendo `senhaTemporaria` e sem eles o convite nasce sem quem leia a senha. Descartado: apagar as duas superfícies que a #13 já tem.
- O menu mora no `layout.tsx`. Uma casca só continua aberta na troca de rota. Descartado: desenhar o menu em `page.tsx` e deixar lista, novo e edição sem barra.
- Em 13 dez 2026 a sanfona fica no cliente `ShellAdministracao`, importado pelo layout que exporta `metadata`. Descartado: `"use client"` no `layout.tsx`, que derruba o build do Next 15, e mover o arquivo que a task 1 já gravou em `cadastros/pacientes/`.
- A primeira chamada de `migrar` grava o `002` no banco vazio e no banco que já tem o `001`. Descartado: só tratar o `return` da linha 51 e deixar o banco novo sem o `002` até o segundo boot.
- O rollback volta o código para `cbdc573` antes de apagar a linha do `002`. Descartado: apagar a linha e subir de novo esta feature, que reaplica o SQL.
- O dia de São Paulo sai de `Intl.DateTimeFormat` com `formatToParts`. Descartado: `TZ` na imagem e biblioteca nova.
- `apagarUsuario` que falha no `23505` continua 502. Descartado: responder 409 com o login ainda no Keycloak.
- O critério 4 e o teste `a lista não devolve a ficha civil` entram no gate da task 2. Descartado: deixar a task cobrir só os critérios 1 a 3.
- CPF e CNS são conferidos antes de `criarUsuario`. Descartado: conferir só depois do login no Keycloak e apagar o usuário no 409.
- CPF e CNS não entram na auditoria. Os outros campos novos entram. Descartado: gravar o documento em `valor_novo` e apagar a trilha no rollback.

## Coding Standards

TypeScript no estilo dos arquivos da edi2117/toda-saude#13 na `main`. Mensagem de erro em português, no corpo `{ mensagem }`, via `ErroHttp`. Não criar módulo, rota, tabela de vínculo nem campo de papel solto. Não renomear a pasta `apps/gestao` nem o papel `gestao`. Não criar task nem ficha de pacientes, campanhas, protocolos ou unidades. Não editar `001_profissional.sql`. Não implementar em cima da árvore `adaptadores/` da `feat/12`: ela não está em `origin/main` `cbdc573`. Não devolver a ficha civil em `GET /profissionais`. Não apagar a revelação única da senha nem o botão de nova senha.

## Pareceres do painel

Painel em 13 dez 2026, executor `cursor-task` (substituto; Claude CLI indisponível). Spec sensível: dado e migration. Nenhum achado de alta ficou em aberto entre papéis.

| Papel | Executor | Veredito | Para onde foi o achado |
| --- | --- | --- | --- |
| produto | cursor-task | Aprovar com ajustes | pm-1 aplicado no texto dos critérios e no card: nome da mãe e RQE continuam de fora, como a tela de 13 dez já decidiu. pm-2 não aplicado: `CRF` permanece só no check, porque nenhum CBO do CSV deriva farmácia. pm-3 aplicado no critério 4, na parte da tela. pm-4 não aplicado: continuam duas tasks, corte já pedido. |
| arquiteto | cursor-task | Aprovar com ajustes | arq-1 aplicado: revelação única e botão de nova senha permanecem. arq-2 aplicado: a casca sai de `page.tsx` e fica em `layout.tsx`. arq-3 aplicado: CPF e CNS são checados antes de `criarUsuario`. arq-4 aplicado junto com seg-1. arq-5 não aplicado: a auditoria depois do commit já é o desenho da #13; este card não muda a transação dela. |
| segurança | cursor-task | Aprovar com ajustes | seg-1 aplicado: a lista devolve o resumo do critério 4. seg-2 aplicado: CPF e CNS não entram na auditoria. seg-3 não aplicado: o check SQL continua sendo só dígitos; o verificador do CPF fica no Zod, como a tabela de 400 já diz. seg-4 não aplicado: o smoke da carga 67 precisa do resto da ficha válido para chegar nessa mensagem, e o 400 não grava. |

Segunda rodada em 13 dez 2026, executor `cursor-task` (substituto; Claude CLI indisponível). Spec sensível: dado e migration. Nenhum achado de alta de produto ou segurança ficou contestado.

| Papel | Executor | Veredito | Para onde foi o achado |
| --- | --- | --- | --- |
| produto | cursor-task | Aprovar com ajustes | pm-1 não aplicado: `CRF` continua só no check; o CSV não deriva farmácia. pm-2 não aplicado: o critério 4 já descreve a tela, e o contrato visual segue os prints, sem teste de browser. pm-3 não aplicado: «devolve» é a resposta da API; a tela aprovada não mostra papel nem conselho. pm-4 não aplicado: os quatro grupos de espera estão no layout aprovado e não ganham ficha. |
| arquiteto | cursor-task | Refazer | arq-1 aplicado: a primeira chamada de `migrar` grava o `002` no banco vazio e no banco que já tem o `001`. arq-2 aplicado: o rollback volta o código para `cbdc573` e não sobe esta feature de novo. arq-3 aplicado: a sanfona fica em `ShellAdministracao`; `layout.tsx` não ganha `"use client"`. arq-4 aplicado: `apagarUsuario` que falha continua 502. arq-5 aplicado: o dia de São Paulo sai de `Intl.DateTimeFormat`. arq-6 não aplicado: a auditoria depois do commit continua o desenho da #13. |
| segurança | cursor-task | Aprovar com ajustes | seg-1 aplicado: a task 2 passa a cobrir o critério 4 e o teste `a lista não devolve a ficha civil`. seg-2 não aplicado: CPF e CNS ficam fora da auditoria; os outros campos novos continuam nela, como a rodada anterior já fechou. |

