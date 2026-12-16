# Completar o CRUD do profissional na administração — Spec

Emenda de 14 dez 2026: caixa de perfil e foto no bucket desta versão. As tasks 1 e 2 continuam feitas. Onde o texto de 13 dez deixa o nome solto no topo do formulário, ou data de nascimento, sexo e cor dentro de Identificação, vale esta emenda.

## References

- Card: [#39](https://github.com/edi2117/toda-saude/issues/39) — repo `edi2117/toda-saude`
- Ficha curta: [#13](https://github.com/edi2117/toda-saude/issues/13) e `planning/12-criar-profissional-cbo/spec.md`
- Cadastros: `../../../documentos/ESPECIFICACAO-CADASTROS.md` seção 4

## Execution

- Repo: `edi2117/toda-saude` (working dir `toda-saude-municipal-ia/`). O card está neste repo. Não abrir card, branch nem PR num repositório da ICSF.
- Base branch: `main`. Não existe `dev`. Em 14 dez 2026 às 19:08 o PR #45 (tasks 1 e 2) foi mesclado e `origin/main` passou de `cbdc573` para `b26ac70`, cuja árvore é idêntica à de `51087a9`. A branch de trabalho já existe: `feat/39-crud-profissional`, HEAD medido em 14 dez 2026 `51087a91a3c3a69f4d561d34b9a069aba48712ec`. A task 3 continua nela. Não abre outra branch e não parte de `cbdc573`.
- Toda medição `file:line` desta spec é de `51087a9`, o HEAD da branch, salvo a que diz o contrário. As medições de 9 a 13 dez são de `cbdc573`, a `main` antes do PR #45, e estão marcadas. As de 14 dez que citam o working tree estão marcadas como working tree e não valem para a task 3: a árvore tem trabalho não commitado de outra frente (relaxamento do contrato, CEP, `campo-erro`, `aviso`), que esta task não usa, não re-executa e não commita.
- Tasks 1 e 2 permanecem feitas. A única task ainda por fazer é `planning/39-crud-profissional/tasks/3-perfil-foto.md`: a caixa de perfil e a foto. Pacientes, campanhas, protocolos e unidades não ganham task.

## Requisitos & critérios de aceite

Papel e conselho continuam derivados do CBO. O cliente não envia `papel` nem `conselho`. Equipe, microárea, situação e a trava de quem não é `gestao` não mudam de regra. Nome da mãe e RQE ficam de fora: a tela aprovada em 13 dez 2026 não tem os dois, e o card passa a dizer o mesmo. A senha temporária continua a da edi2117/toda-saude#13: uma revelação depois do POST e o botão de nova senha na edição enquanto a situação é `convite_pendente`.

1. Dado um token `gestao`, quando cria, abre ou edita o profissional com a ficha abaixo, então a resposta traz a ficha já normalizada e um GET seguinte devolve essa mesma ficha. Normalizada quer dizer: dígitos só em CPF, CNS, telefone, CEP, CNES e CNPJ; texto aparado; `complemento` e `etnia` vazios voltam `""`; CNES ou CNPJ ausente ou `""` volta `null`, e o outro volta com dígitos. A criação continua com `situacao: "convite_pendente"` e `senhaTemporaria`, e o GET não traz `senhaTemporaria`.
   - Identificação: `nome`, `cpf` (11 dígitos com os dois verificadores), `cns` (15 dígitos), `nascimento` (`AAAA-MM-DD`, não posterior a hoje em `America/Sao_Paulo`), `sexo` (`feminino` ou `masculino`), `cor` (`branca`, `preta`, `parda`, `amarela` ou `indigena`), `etnia` (obrigatória só quando `cor` é `indigena`; senão string vazia), `naturalidade`, `nacionalidade`, `escolaridade` (`fundamental_incompleto`, `fundamental_completo`, `medio_incompleto`, `medio_completo`, `superior_incompleto`, `superior_completo`, `especializacao`, `mestrado` ou `doutorado`).
   - Contato e endereço: `email`, `telefone` (10 ou 11 dígitos), `cep` (8 dígitos), `logradouro`, `numero`, `complemento` (pode ser vazio), `bairro`, `municipio`, `uf` (a mesma lista de UF já usada no conselho).
   - Classe: `numeroConselho`, `ufConselho`, `cbo`, `conselho` derivado. O check do conselho aceita `CRM`, `COREN`, `CRO`, `CREFITO`, `CRFa`, `CRP`, `CRN` e `CRF`.
   - Vínculo, um só: `cnes` (7 dígitos) ou `cnpj` (14 dígitos), pelo menos um; `tipoVinculo` (`autonomo`, `clt`, `socio`, `cooperado`, `estatutario` ou `residente`); `cargaHoraria` inteiro de 0 a 66. Unidade, equipe e microárea continuam obrigatórias como hoje.
2. Dado o mesmo token, quando o corpo viola uma regra da tabela de erros, então a resposta é 400 com aquela `mensagem` e nada é gravado. CPF repetido em `profissional` é 409 `CPF já cadastrado.` CNS repetido em `profissional` é 409 `CNS já cadastrado.` Os dois 409 valem na checagem anterior à criação da conta de autenticação e também quando o PostgreSQL responde `23505` em `profissional_cpf_key` ou `profissional_cns_key`, no POST e no PATCH. Carga acima de 66 é 400 `Carga horária acima de 66 horas.` E-mail repetido e número de conselho repetido continuam 409 como na edi2117/toda-saude#13.
3. Dado o profissional que já existe antes desta migração (`cpf` nulo), quando `gestao` o abre, então os campos novos vêm `null`. Quando o edita com a ficha do critério 1, então o GET seguinte devolve a ficha nova. Token sem `gestao` continua 403 `Sem permissão para cadastrar profissional.`
4. Dado o mesmo token, quando lista os profissionais, então cada item traz só `id`, `nome`, `email`, `cbo`, `papel`, `conselho`, `numeroConselho`, `ufConselho`, `unidade`, `equipe`, `microarea` e `situacao`. O JSON da lista não tem `cpf`, `cns`, `nascimento`, `sexo`, `cor`, `etnia`, `naturalidade`, `nacionalidade`, `escolaridade`, `telefone`, `cep`, `logradouro`, `numero`, `complemento`, `bairro`, `municipio`, `uf`, `cnes`, `cnpj`, `tipoVinculo`, `cargaHoraria`, `fotoUrl` nem `foto_chave`. A ficha civil continua só no GET por id, no POST e no PATCH. `fotoUrl` sai no GET por id, no POST, no PATCH e na resposta do upload; `foto_chave` não sai em JSON nenhum. Na tela, Novo grava a ficha do critério 1 e a edição reabre esses campos; carga 67 mostra `Carga horária acima de 66 horas.` e a lista não ganha linha.
5. Dado o formulário de criar ou o de editar, quando a tela abre, então `nome`, data de nascimento, `sexo` e `cor` aparecem juntos, nesta ordem, dentro de uma caixa no topo do formulário, antes do CBO. A caixa tem fundo `#f0fdfa` e borda `1px solid #e2e8f0`. Etnia não entra na caixa: continua em Identificação, depois do CNS. A caixa tem o campo Foto. Sem arquivo escolhido e sem foto gravada, só o input aparece. Com foto gravada ou com arquivo escolhido, a imagem aparece na caixa. Não há avatar de estoque nem controle de remover.
6. Dado um token `gestao`, quando a ficha é salva e há um arquivo `image/jpeg`, `image/png` ou `image/webp` de 1 a 2000000 bytes, então a API grava o objeto no bucket `fotos`, chave `fotos/profissional/{id}/{uuid}.{ext}`, e o GET por id devolve `fotoUrl` com `X-Amz-Expires=300`. Sem arquivo, não há segunda requisição e a foto já gravada permanece. Arquivo ausente, vazio, maior que 2000000 bytes ou de outro tipo: 400 `Foto inválida.` e a chave anterior permanece. Falha ao guardar o objeto: 503 `Não foi possível guardar a foto.` e a chave anterior permanece. Na criação, `senhaTemporaria` aparece uma vez mesmo se esse upload falhar, e um segundo clique não cria outro profissional: `seguindo.current` é posto `true` antes do POST e só volta a `false` quando o POST falha, quando o upload falha, ou quando a espera de 3000 ms termina sem a navegação acontecer. Na edição, se o upload falhar, os outros campos ficam salvos e a foto anterior continua.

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

- `git branch -a` em 9 dez 2026 não tem `dev`. Naquela data `origin/main` era `cbdc573`; em 14 dez 2026 o merge do PR #45 o levou a `b26ac70`. As medições `git show cbdc573:` abaixo foram feitas entre 9 e 13 dez 2026, quando `origin/main` ainda era esse commit: reexecutá-las hoje contra `origin/main` devolve a árvore pós-PR #45 e não casa com o que está escrito. A branch de trabalho desta sessão era `feat/12-criar-profissional-cbo` (`91fbd9f`), que move arquivos de `services/api/src/profissionais/` em relação à `main`. A spec nomeia os caminhos da `main`.
- `git show cbdc573:apps/gestao/app/cadastros/profissionais/formulario.tsx`: `corpoVazio` nas linhas 10–18 pede nome, e-mail, CBO, número e UF do conselho, unidade, equipe e microárea. Papel e conselho são só leitura nas linhas 104–108.
- `git show cbdc573:packages/contracts/src/profissional.ts`: `corpoProfissional` nas linhas 44–71 tem só esses campos.
- `git show cbdc573:services/api/db/001_profissional.sql`: a tabela `profissional` nas linhas 9–20 tem as colunas atuais e o check de conselho sem `CRF`. O arquivo é o único em `services/api/db/` na `main`.
- `git show cbdc573:services/api/src/db/migrate.ts`: `migrar` volta nas linhas 50–51 quando `001_profissional.sql` já está em `schema_migracao` e não lê outro SQL.
- `git ls-tree -r --name-only cbdc573 -- services/api/src/profissionais`: `catalogo.ts`, `cbo.ts`, `cbos.controller.ts`, `criar.ts`, `profissionais.controller.ts`, `profissionais.service.ts`. Não há a pasta `adaptadores/` da branch `feat/12`.
- `git show cbdc573:services/api/src/db/pool.ts` linha 7 devolve `new Pool({ connectionString })`, sem parser de data. O `pg` converte coluna `date` em `Date` do JavaScript.
- `git show cbdc573:services/api/src/profissionais/profissionais.service.ts` linhas 180–181: no PATCH, qualquer `23505` que não seja `usuario_email_key` vira `Número de conselho já cadastrado.`
- `git show cbdc573:services/api/src/profissionais/criar.ts` linhas 127–138: qualquer erro do insert apaga o login e responde 502 `Não foi possível criar o login.`
- `git show cbdc573:apps/gestao/app/cadastros/profissionais/[id]/page.tsx` linhas 51–60: `setValor` copia só as oito chaves atuais. Linhas 140–144 mostram a senha uma vez (`Esta senha não aparece de novo.`). Linhas 157–163 mostram o botão `Nova senha temporária` quando `situacao` é `convite_pendente`.
- `git show cbdc573:apps/gestao/app/cadastros/profissionais/novo/page.tsx` linhas 94–101, medido em 13 dez na `main`: depois do POST a tela mostra `senhaTemporaria` uma vez e a frase `Esta senha não aparece de novo.` No working tree de 14 dez isso não está mais aí; a premissa de 14 dez, abaixo, é a que vale para a task 3.
- `git show cbdc573:services/api/src/profissionais/profissionais.service.ts` linhas 43–69: `listarProfissionais` e `obterProfissional` usam a mesma `CONSULTA`. `apps/gestao/app/cadastros/profissionais/page.tsx` linhas 31 e 55–61 guardam o JSON inteiro e a tabela mostra nome, e-mail, CBO, papel, conselho, unidade e situação.
- `git show cbdc573:services/api/src/profissionais/criar.ts` linhas 67–97: e-mail e conselho são checados antes da criação da conta de autenticação. O insert do profissional está nas linhas 109–125, depois da criação da conta de autenticação.
- `git show cbdc573:apps/gestao/app/layout.tsx` linhas 8–11: o `body` envolve toda página num `div` de margem 24 e `maxWidth` 640. Medido nesta sessão em 13 dez 2026, `origin/main` `cbdc573`.
- `git show cbdc573:services/api/test/profissionais.test.ts` linhas 23–32 definem `fichaValida` sem a ficha nova. A linha 91 de `cbdc573` faz `corpoProfissional.parse` em cima dela. Em `51087a9` a constante ocupa as linhas 24–54 e o `parse` está na 127.
- `docker exec arq-postgres psql -U todasaude -d todasaude` em 9 dez 2026: `schema_migracao` tem `001_cadastro_acesso.sql` e `001_profissional.sql`. `profissional` tem 1 linha, `conselho = CRM`, `cbo = 225130`, `papel = medicina`, e as 10 colunas atuais. A constraint medida é `profissional_conselho_check`. Não há container `todasaude-postgres`.
- `cadastros/cbo-cabergs-tiss-2021.csv` não tem código `2234`. Nenhum CBO do CSV deriva `CRF`. `223810` continua `CRFa` em `services/api/src/profissionais/cbo.ts` linhas 12 e 6–15 na cópia da `main` (`git show cbdc573:services/api/src/profissionais/cbo.ts`).
- Em 13 dez 2026, `apps/gestao/app/page.tsx` linha 6 é `<h1>Gestão</h1>` e a linha 7 é a frase "Painel, mapa e campanha. Nenhuma rota recebe identificador de cidadão." `apps/gestao/app/layout.tsx` linha 2 é `title: "Toda Saúde — Gestão"`. `apps/gestao/package.json` só declara o script `dev`. O card 39 não tem comentário `gm:fase`.
- Em 13 dez 2026, `git show cbdc573:services/api/src/main.ts` linha 11 chama `migrar` uma vez antes do `listen`. `migrate.ts` linhas 50–51 voltam quando o `001` já está registrado. `criar.ts` linhas 133–138 engolem a falha de `apagarUsuario` e respondem 502.
- Em 13 dez 2026, `HEAD` `4f62c75` da `feat/39-crud-profissional`: `apps/gestao/app/layout.tsx` importava `ShellAdministracao` e exportava `metadata`, sem `"use client"` — no PR #45 (mesclado em 14 dez) isso migrou para `administracao/layout.tsx` e `cadastros/layout.tsx`, e a raiz ficou só com `globals.css` (medido em `51087a9`). `apps/gestao/app/cadastros/pacientes/shell-administracao.tsx` linha 1 é `"use client"`. Antes desta rodada, `tasks/2-profissionais.md` cobria os critérios 1, 2 e 3 e omitia o teste `a lista não devolve a ficha civil`.

Em 14 dez 2026, no working tree de `feat/39-crud-profissional` (HEAD `51087a91a3c3a69f4d561d34b9a069aba48712ec`) e nos containers locais:

- `git branch -a` não tem `dev`.
- `apps/gestao/app/cadastros/profissionais/formulario.tsx` linhas 161–163 desenham o nome no topo. Linhas 193–213 começam Identificação e desenham nascimento, sexo e cor. Etnia está na linha 214. Não há campo de foto. `Titulo`, linhas 356–367, usa 12px, peso 750, caixa alta e `#0f766e`.
- `planning/39-crud-profissional/layout.html` linhas 15–19 definem `--line: #e2e8f0` e `--wash: #f0fdfa`.
- `services/api/src/profissionais/profissionais.controller.ts` linhas 31–66 têm o POST, o GET da coleção, o GET por id, o PATCH e o POST da senha. Não há rota de foto. Linhas 76–77 respondem `{ mensagem }` a partir de `ErroHttp`.
- `services/api/src/profissionais/profissionais.service.ts` linhas 88–93 selecionam o resumo sem coluna de foto. Linhas 189–196 atualizam a ficha sem `foto_chave`. `gravarAuditoria`, linhas 439–452, grava `valor_anterior` e `valor_novo`.
- `services/api/src/profissionais/criar.ts` linha 56 define `fichaDeCorpo`, que devolve `id`. Em `51087a9` (medido em 15 dez 2026), `apps/gestao/app/cadastros/profissionais/novo/page.tsx` guarda `senhaTemporaria` na linha 59 e desenha o bloco das três linhas a partir da linha 64 — a senha, `Esta senha não aparece de novo.` e `http://localhost:3012/entrar` —, com o botão `Cadastrar outro` na linha 85; ele não navega para a lista e não tem `seguindo`. `[id]/page.tsx` tem o mesmo bloco nas linhas 142–147 e o botão `Nova senha temporária` nas linhas 158–164; `salvar` (linha 96) não navega para a lista e não tem `seguindo`. Nenhum dos dois espera 3000 ms.
- `services/api/package.json` não declara cliente S3 e não declara `multer`. `@nestjs/platform-express` está na linha 11. O store do pnpm tem `multer@2.5.0`, mas `require.resolve("multer")` a partir de `services/api` falha com `MODULE_NOT_FOUND`, e `node_modules/.pnpm/@types+multer*` não existe. Não existe `services/api/src/cadastro/minio.ts` nem a string `foto_chave` em `services/api/src`.
- `services/api/src/db/migrate.ts` linhas 6 e 100–102 aplicam `002_profissional_ficha.sql` e param. `services/api/db/` tem só `001_profissional.sql` e `002_profissional_ficha.sql`.
- `docker exec todasaude-postgres psql -U todasaude -d todasaude`: `schema_migracao` tem `001_cadastro_acesso.sql`, `001_profissional.sql` e `002_profissional_ficha.sql`. `profissional` tem 42 linhas. Não há coluna `foto_chave`.
- `dev/compartilhado/docker-compose.yml` linhas 136–138 criam `local/fotos`, `local/planos-de-parto` e `local/anexos`. O log de `todasaude-compartilhado-minio-init-1` (exit 0) contém `Bucket created successfully local/fotos`. A porta publicada é `9010:9000`, linha 107. `services/api/docker-compose.yml` linha 33 aponta `S3_ENDPOINT` para `http://minio:9000`.
- `apps/gestao/app/cadastros/profissionais/aviso.tsx` **não existe em `51087a9`**: é arquivo não rastreado (`??` em `git status`, medido em 15 dez 2026), de outra frente, com `ESPERA_SALVO_MS` 3000. A task 3 não importa dele nem o commita: a espera de 3000 ms da task 3 é um `setTimeout` local dentro de cada página.
- `require.resolve("multer")` rodado em `services/api/` responde `MODULE_NOT_FOUND`; `ls node_modules/.pnpm/@types+multer*` não acha nada; `ls services/api/node_modules/@types` mostra só `node` e `pg`. `@nestjs/platform-express` resolve normalmente. Registry acessível: `npm view @aws-sdk/client-s3 version` devolveu `3.1190.0`.
- `docker exec todasaude-postgres psql -U todasaude -d todasaude`: `schema_migracao` tem `001_cadastro_acesso.sql`, `001_profissional.sql` e `002_profissional_ficha.sql`; `profissional` tem 42 linhas, `count(cpf)` 42, e a coluna `foto_chave` não existe.
- `docker logs todasaude-compartilhado-minio-init-1` contém `Bucket created successfully 'local/fotos'`, e `todasaude-minio` sobe publicado em `0.0.0.0:9010->9000/tcp`.

## Technical Overview

A mesma ficha de `profissional` ganha identificação civil, contato, endereço e um vínculo. Não ganha nome da mãe nem RQE. Não nasce tabela de vínculo. A migração da ficha é um segundo arquivo, aditivo e anulável. A API exige os campos novos em todo POST e PATCH. O GET da linha antiga devolve `null` nesses campos até alguém editar. Conselho e papel seguem o CBO. `CRF` entra no check; a derivação atual não o produz.

A emenda de 14 dez 2026 não muda esse contrato. Ela agrupa nome, nascimento, sexo e cor numa caixa no topo e grava a foto numa coluna nova, por uma rota separada, no bucket `fotos` que o MinIO desta versão já tem. Não nasce serviço de arquivo.

## Implementation Details

### Migração

Não editar `001_profissional.sql`. Criar `services/api/db/002_profissional_ficha.sql`. `main.ts` chama `migrar` uma vez, na linha 11 de `cbdc573` (linha 34 em `51087a9`), e só então escuta. A primeira chamada grava o `002` antes de voltar, nos dois bancos:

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
- ✅ Já feito na task 2, medido em `51087a9`: a `CONSULTA` única não existe mais. `listarProfissionais` (linha 107) consulta `RESUMO` (linha 88) e devolve só as colunas do critério 4. `obterProfissional` (linha 116) e `atualizarProfissional` (linha 148) consultam `FICHA` (linha 95), com `to_char(p.nascimento, 'YYYY-MM-DD') as nascimento` na linha 99; criar responde com `fichaDeCorpo` (linha 56 de `criar.ts`). Não ler a coluna `date` crua: o pool não tem parser, e o `pg` devolveria um `Date`. `fichaDe` (linha 310) repassa essa string, ou `null` quando o banco é nulo. As outras chaves novas seguem a coluna: nulo sai `null`, string vazia sai `""`. O resumo da lista não chama essa `fichaDe`. Para a task 3 o que muda é só `Leitura da foto`: `p.foto_chave` entra na seleção da ficha e não sai no JSON.
- `diferencas` inclui cada campo novo, exceto `cpf` e `cns`, e compara string com string. `cargaHoraria` compara `String(inteiro)`. Nulo no banco segue `null` em `valor_anterior`; `gravarAuditoria` já grava `null`. Não converter nulo em `""`. CPF e CNS não entram em `valor_anterior` nem em `valor_novo`.
- A criação continua com um único insert de auditoria `acao = 'criar'` e `campo` nulo.
- ✅ Já feito na task 2, medido em `51087a9`: CPF e CNS repetidos são conferidos no próprio `profissional`, com os dígitos já normalizados, e respondem 409 — `criar.ts` linhas 161 e 163, antes de `senhaTemporaria` (linha 165) e da criação da conta de autenticação (linha 168). Um 409 nesse ponto não cria conta de autenticação. Não consultar `paciente`. A task 3 não mexe nisso.
- ✅ Já feito na task 2, medido em `51087a9`: o `catch` do insert desfaz a transação, chama `mensagemUnica(nomeRestricao(erro))`, apaga o login recém-criado e só então responde — `criar.ts` linhas 237–252. `profissional_cpf_key` → `CPF já cadastrado.` `profissional_cns_key` → `CNS já cadastrado.` `profissional_conselho_uf_conselho_numero_conselho_key` → `Número de conselho já cadastrado.` (linhas 47–51), cada um respondido 409. Outro erro do insert continua 502 `Não foi possível criar o login.` Se `apagarUsuario` lançar, a resposta também é 502: o 409 só sai depois que o login sumiu. A task 3 não mexe nisso.
- ✅ Já feito na task 2, medido em `51087a9`: `profissionais.service.ts` tem `mensagemDaRestricao` nas linhas 374–378, que devolve a mensagem dos três nomes acima e `undefined` para qualquer outra restrição — inclusive `usuario_email_key`, que fica como está. O PATCH não mapeia mais tudo para `Número de conselho já cadastrado.` A task 3 não mexe nisso.
- O corpo local `Corpo` em `criar.ts` passa a ter os campos novos. Papel e conselho enviados pelo cliente continuam descartados.
- `cargaHoraria` no Zod é `z.number` com `invalid_type_error` e `required_error` `Carga horária inválida.`, inteiro com a mesma mensagem. Inteiro maior que 66 usa `Carga horária acima de 66 horas.` Inteiro menor que 0 usa `Carga horária inválida.`

Rotas continuam `POST /profissionais`, `GET /profissionais`, `GET /profissionais/:id`, `PATCH /profissionais/:id`. Quem não é `gestao` não muda.

### Administração

✅ Já feito na task 2, medido em `51087a9`. `apps/gestao/app/textos.ts` exporta `tituloHome` `"Administração"`, `fraseHome` `"Painel, mapa e campanha. Nenhuma rota recebe identificador de cidadão."` e `tituloDocumento` `"Toda Saúde — Administração"`. `apps/gestao/app/administracao/page.tsx` usa os dois primeiros e não desenha o menu. Quem exporta `metadata` e continua Server Component é `apps/gestao/app/administracao/layout.tsx` — e `apps/gestao/app/cadastros/layout.tsx`, do mesmo jeito —, importando `ShellAdministracao` em volta de `{children}` e sem `"use client"`. O menu mora em `apps/gestao/app/cadastros/pacientes/shell-administracao.tsx` (`ShellAdministracao`, `"use client"` na linha 1). `apps/gestao/app/layout.tsx` é só a raiz: importa `./globals.css` e não tem `metadata` nem shell. A task 2 não move esses arquivos e não desenha outra sanfona. O papel do token continua `gestao`. A pasta `apps/gestao` não é renomeada.

O menu é o de `layout.html`, uma instância só, no layout. Home abre a página da home. Profissional, Pacientes, Campanhas, Protocolos e Unidades são sanfonas; abrir uma fecha as outras. O grupo cuja rota casa com o caminho atual começa aberto. Profissional > Lista e Novo apontam para `/cadastros/profissionais` e `/cadastros/profissionais/novo`, que a task 2 passa a desenhar como os prints, só o miolo. Lista e Novo dos outros quatro mostram o texto de espera que já está em `layout.html`, sem campo e sem gravação. Não há tela de ficha antiga.

### Tela

A ordem de 13 dez (nome solto, depois CBO, e nascimento, sexo e cor dentro de Identificação) fica substituída pela caixa desta emenda. O resto não muda de ordem: CBO, número e UF do conselho, unidade, equipe, microárea, Identificação (CPF, CNS, etnia, naturalidade, nacionalidade, escolaridade), e-mail, telefone, CEP, logradouro, número, complemento, bairro, município, UF, CNES, CNPJ, tipo de vínculo, carga horária semanal. Selects para sexo, cor, escolaridade, UF do endereço e tipo de vínculo. O rótulo visível do vínculo é Autônomo, CLT, Sócio/proprietário, Cooperado, Estatutário, Residente; o valor enviado é o slug. O formulário não mostra nome da mãe, RQE, papel nem conselho, e o corpo não traz `nomeMae` nem `rqe`. A resposta também não traz essas chaves. Situação continua só leitura na edição. A lista em `page.tsx` não ganha coluna e o estado dela guarda `ResumoProfissional`, não a ficha civil. A frase da senha e o botão `Nova senha temporária` de `[id]/page.tsx` (bloco nas linhas 142–147, botão nas linhas 158–164 de `51087a9`) permanecem. A criação passa a mostrar a mesma frase, na ordem da seção Perfil e foto. O botão de nova senha continua só enquanto a situação é `convite_pendente`. Os dois blocos passam a usar `.btn.primary` e o texto de 16px desta spec. Não nasce outra tela de senha.

Carga horária não passa pela função `texto`, que grava string. O estado desse campo é `number | string`. Se o texto do input casa `/^\d+$/`, guarda o número; qualquer outro texto, inclusive vazio, guarda a string. O submit envia esse valor. `corpoVazio.cargaHoraria` é `""`.

✅ Já feito na task 2, medido em `51087a9`: `apps/gestao/app/cadastros/profissionais/[id]/page.tsx` tem `textoOuVazio` na linha 18 e `valorDaFicha` na linha 22, que copia todas as chaves — `cargaHoraria` nula vira `""` na linha 52. Sem isso a ficha antiga não abre no formulário e o tipo novo não compila. `novo/page.tsx` continua partindo de `corpoVazio`. A task 3 não mexe nisso.

### Layout aprovado em 13 dez 2026

Eddie aprovou `planning/39-crud-profissional/layout.html` e, no mesmo dia, pediu o padrão de botão, campo e tipografia de `documentos/prototipo/site-publico.html#login`. A lista não ganha coluna. A página não rola: a barra fica no painel do formulário e da lista, para a troca de tela não deslocar o conteúdo. O menu é lateral. O primeiro item é Home e abre a home da administração: título "Administração" e a frase "Painel, mapa e campanha. Nenhuma rota recebe identificador de cidadão." A marca do menu e o `<title>` também dizem Administração. O papel do token e a pasta `apps/gestao` continuam `gestao`. Profissional, Pacientes, Campanhas, Protocolos e Unidades são grupos, cada um com o submenu Lista e Novo. Os cinco recolhem em sanfona, e abrir um fecha os outros. Só Profissional tem lista e ficha. Lista e Novo dos outros quatro mostram o texto de espera de `layout.html` e não ganham task. Os prints estão em `prints/`: `administracao-home.png`, `profissional-lista.png`, `profissional-novo.png`, `profissional-editar.png`. Não há tela nova de senha nem de ficha antiga. A revelação única depois do POST e o botão na edição ficam. Abrir um nome da lista continua na edição. O menu que os prints mostram em volta da lista, do novo e da edição é o layout, não uma cópia em cada página.

- A fonte é Inter, 16px, entrelinha 1.5, cor `#0f172a`, texto secundário `#334155`, fundo `#f8fafc`. O título da tela é 28px, entrelinha 1.15, espaçamento `-0.03em`. O título de bloco é o kicker do site: 12px, peso 750, caixa alta, espaçamento `0.06em`, cor `#0f766e`.
- O campo é o do login: rótulo em bloco, 16px, peso 700, margem `14px 0 6px`; input e select com largura total, altura mínima 44px, fundo branco, borda `#cbd5e1`, raio 10px e padding `10px 12px`. Foco visível com contorno de 3px `#0369a1`. Os campos continuam na grade de duas colunas. Nome ocupa a linha inteira dentro da caixa. CBO, unidade, escolaridade, e-mail e logradouro ocupam a linha inteira da grade de fora. A ordem de leitura é a da emenda.
- Identificação começa no CPF, segue no CNS e na etnia, e não tem nome da mãe, nascimento, sexo nem cor. Contato e endereço começa no e-mail e termina na UF, sem RQE. Vínculo começa no CNES e termina na carga horária, sem papel e sem conselho.
- Situação, só na edição, fica só leitura, com fundo `#f1f5f9` e a mesma borda do campo. Salvar e Novo profissional são `.btn.primary`: teal `#0f766e`, texto branco, altura mínima 44px, padding `10px 16px`, raio 10px, peso 700. O botão `Nova senha temporária` usa `.btn.primary`. `.btn.ghost` fica no CSS (fundo branco, borda `#e2e8f0`) e esta tela não usa. O erro é 14px, cor `#9f1239`. Na lista, a situação que já existe vira selo: convite pendente no azul `#0369a1` sobre `#e0f2fe`, ativo no verde `#047857` sobre `#d1fae5`.

✅ Já feito na task 2, medido em `51087a9`: `apps/gestao/app/globals.css` (556 linhas) tem `.panel` na linha 180, `.btn.primary` na 226 e `.btn.ghost` na 231, e `apps/gestao/app/layout.tsx` já o importa. O kicker desta tela não vem do CSS: `.kicker` só existe escopado em `.publico` (linha 325), e o título de bloco é o componente `Titulo` de `apps/gestao/app/cadastros/profissionais/formulario.tsx` (linha 298). A task 3 só usa essas classes na caixa de perfil. Não copiar a tela do paciente. Não colocar `"use client"` no `layout.tsx`.

### Perfil e foto (14 dez 2026)

A caixa é a primeira coisa dentro do `<form>` de `formulario.tsx`, antes do CBO. É um `div` com `gridColumn: "1 / -1"`, `background: "#f0fdfa"`, `border: "1px solid #e2e8f0"`, `borderRadius: 10`, `padding: 16`, `margin: "0 0 8px"`, `display: "grid"`, `gridTemplateColumns: "1fr 1fr"`, `columnGap: 16`. Não cria variável de cor. Não usa `Titulo` dentro da caixa.

Dentro da caixa, nesta ordem: Foto (linha inteira), Nome (linha inteira, o mesmo input de hoje), Data de nascimento, Sexo, Cor. Nascimento, sexo e cor saem de Identificação. Etnia fica em Identificação, imediatamente depois do CNS. O input de arquivo tem `type="file"`, `accept="image/jpeg,image/png,image/webp"` e rótulo `Foto`. O `id` é `foto`. A imagem, quando existe, tem `alt="Foto do profissional"`, 96 por 96, `objectFit: "cover"`, `borderRadius: 10`. Sem `fotoUrl` e sem arquivo escolhido, não há `img`. Não há botão de remover nem de limpar.

O arquivo não entra em `CorpoProfissional` nem no JSON do POST ou do PATCH. `novo/page.tsx` e `[id]/page.tsx` guardam `File | null` fora do `valor`. O formulário recebe `foto: { url: string | null; arquivo: File | null; aoEscolher: (arquivo: File | null) => void }`. As duas páginas passam essa prop. `aoEscolher` recebe `evento.target.files?.[0] ?? null`. Se `arquivo` não é null, a prévia usa `URL.createObjectURL` e o efeito revoga a URL ao trocar o arquivo ou ao desmontar. Senão, se `url` não é null, o `src` é `url`.

Criar (`novo/page.tsx`):

1. O clique em Salvar põe `seguindo.current = true` **antes** de chamar `criarProfissional`, e o POST não envia o arquivo. Em `51087a9` `novo/page.tsx` não tem `seguindo` nenhum (medido em 15 dez 2026): sem essa trava na frente do POST, dois cliques rápidos criam dois profissionais.
2. Se o POST falha, `seguindo.current` volta a `false`, a tela fica, mostra `mensagem` e não chama a rota da foto.
3. Se o POST responde 201, guarda `id` e `senhaTemporaria`. Desenha as três linhas que a edição já tem: a senha, `Esta senha não aparece de novo.` e `http://localhost:3012/entrar`. Isso acontece antes da rota da foto.
4. Se não há arquivo, espera 3000 ms com um `setTimeout` local — sem importar helper de outro arquivo — e vai para `/cadastros/profissionais`.
5. Se há arquivo, chama `POST /profissionais/{id}/foto`. Sucesso: espera 3000 ms e a mesma ida para a lista. Falha: não espera, não navega e `seguindo.current` volta a `false`. A senha continua na tela. A `mensagem` da API aparece no erro de 14px `#9f1239`. O profissional já existe, sem foto.
6. Com `id` já guardado, outro clique não chama `criarProfissional` — o guarda de `seguindo` continua de pé enquanto a espera corre. Se ainda há arquivo, só repete a rota da foto. Se o arquivo foi trocado, manda o novo. Se não há arquivo, faz o passo 4.

Editar (`[id]/page.tsx`):

1. Todo Salvar continua no PATCH da ficha primeiro, e põe `seguindo.current = true` antes de chamá-lo — em `51087a9` `salvar` (linha 96 de `[id]/page.tsx`) não tem essa trava.
2. PATCH com falha: `seguindo.current` volta a `false`, não chama a rota da foto. A foto gravada não muda.
3. PATCH com sucesso e sem arquivo novo: espera 3000 ms com um `setTimeout` local e vai para a lista. A foto gravada não muda.
4. PATCH com sucesso e com arquivo: chama a rota da foto. Sucesso: espera 3000 ms e a lista. Falha: não navega e `seguindo.current` volta a `false`. Os campos do PATCH ficam salvos. A foto anterior continua. O erro é a `mensagem`. Outro Salvar faz o PATCH de novo e, se ainda há arquivo, tenta a foto de novo. `seguindo` fica true só enquanto o POST, o PATCH, o upload ou a espera de 3000 ms está em curso, e volta a false se o POST, o PATCH ou o upload falha, ou se a espera termina sem a navegação acontecer. Na criação, com `id` já guardado, o clique não chama `criarProfissional` mesmo que o guarda deixe passar.

Ao abrir a edição, `foto.url` é o `fotoUrl` do GET. `fotoUrl` null abre sem imagem.

### Rota da foto

`POST /profissionais/:id/foto`, HTTP 200. Multipart, campo `foto`. Quem não é `gestao` recebe 403 `Sem permissão para cadastrar profissional.` e nada é gravado. Id que não é uuid, ou uuid sem linha: 404 `Profissional não encontrado.` O uuid é `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`, conferido **antes do `guardar` e antes do SQL**: id fora do formato não toca o bucket nem o banco e não deixa objeto. O `guardar` acontece só depois, e é dele o 404 de uuid válido sem linha, que apaga a chave nova.

O controller usa `FileInterceptor("foto", { limits: { fileSize: 2_000_000 } })` de `@nestjs/platform-express`, `@UploadedFile() arquivo?: Express.Multer.File` e `@UseFilters(FotoErro)` só nesse método. Arquivo com `bytes.length === 2_000_000` é válido. Se esta versão do multer recusar o tamanho igual ao limite, o interceptor passa a usar `2_000_001` e o serviço continua recusando só `length > 2_000_000`.

`services/api/src/profissionais/foto-erro.ts` exporta `mensagemDeFoto(erro: unknown): string | undefined` e o filtro `FotoErro`. Medido em 15 dez 2026 em `node_modules/.pnpm/@nestjs+platform-express@11.2.12_*/node_modules/@nestjs/platform-express/multer/multer/multer.utils.js`: o `transformException` do Nest roda entre o erro do multer e o filtro e o converte. `LIMIT_FILE_SIZE` vira `PayloadTooLargeException` (413); `LIMIT_UNEXPECTED_FILE`, `LIMIT_FIELD_*` e os erros de multipart viram `BadRequestException` (400), sempre com a mensagem do multer. O `MulterError` original nunca chega ao filtro, então `erro instanceof MulterError` é sempre falso e esse caminho não detecta nada.

- `mensagemDeFoto` devolve `Foto inválida.` quando `erro` é `PayloadTooLargeException` ou `BadRequestException` — os dois tipos que esse `transformException` produz. Qualquer outro valor devolve `undefined`.
- `FotoErro` é `@Catch(PayloadTooLargeException, BadRequestException)`. Só esses dois tipos entram, e ele responde `400 { mensagem: mensagemDeFoto(erro) }`. `@Catch()` sem tipos não serve: medido em `node_modules/.pnpm/@nestjs+core@*/node_modules/@nestjs/core/exceptions/exceptions-handler.js`, `invokeCustomFilters` conta como respondida qualquer filtro que devolva algo que não é `Observable` nem `Error` (`isLeftUnanswered`), então uma exceção que o filtro não escrevesse deixaria a requisição pendurada para sempre. Com os dois tipos no `@Catch`, o resto das exceções cai em `super.catch`, o tratador padrão do Nest.
- As exceções do serviço não são problema: `chamar` em `profissionais.controller.ts` converte `ErroHttp` em `HttpException({ mensagem }, status)` dentro do próprio método, e `HttpException` não é instancia de `PayloadTooLargeException` nem de `BadRequestException`. Assim 403, 404, 503 e o 400 `Foto inválida.` do serviço saem pelo tratador padrão, com a mesma forma `{ mensagem }` de hoje, e o filtro só vê o que veio do multipart.

`services/api/package.json` ganha `multer@2.5.0` em `dependencies` e `@types/multer` em `devDependencies`, declarados com `pnpm add -F @todasaude/api`. `@types/multer` é o que dá a tipagem `Express.Multer.File` ao `@UploadedFile()` e puxa `@types/express` junto (medido em 15 dez 2026: `npm view @types/multer dependencies` devolve `{ '@types/express': '*' }`, versão 2.3.0); `multer` fixa no lockfile a mesma `2.5.0` que `@nestjs/platform-express@11.2.12` já usa, para o pnpm não resolver duas. Medido em 14 dez 2026: `require.resolve("multer")` a partir de `services/api` responde `MODULE_NOT_FOUND` e `node_modules/.pnpm/@types+multer*` não existe — o pnpm deste workspace é isolado (sem `.npmrc`, sem hoisting público), então o `multer` que o platform-express puxa só mora em `node_modules/.pnpm/multer@2.5.0` e não é alcançável de `src/`.

Sem arquivo no campo: o controller responde 400 `Foto inválida.` e não chama o serviço. Com arquivo, chama `guardarFotoProfissional({ autorizacao, id, arquivo: { bytes: arquivo.buffer, mimetype: arquivo.mimetype } }, this.deps(), this.arquivos)`, onde `autorizacao` é o cabeçalho `authorization` da requisição — o mesmo que os outros métodos do controller já leem.

`guardarFotoProfissional(pedido: { autorizacao?: string; id: string; arquivo: { bytes: Buffer; mimetype: string } }, deps: Dependencias, arquivos: PortasArquivo)` em `services/api/src/profissionais/foto.ts`, no mesmo formato do `atualizarProfissional(pedido, deps, esquema, arquivos)` de `profissionais.service.ts`: o `pedido` primeiro, os `deps` depois, `arquivos` por último, depois dos argumentos que já existem. Nada disso entra em `Dependencias`:

- Exige `gestao` por `exigirGestao(pedido.autorizacao, deps)`, como `obterProfissional` faz.
- `bytes.length < 1` ou `bytes.length > 2_000_000`: 400 `Foto inválida.` Não chama o bucket.
- `mimetype` fora de `image/jpeg`, `image/png`, `image/webp`: 400 `Foto inválida.` Não olha extensão nem bytes mágicos. A extensão da chave é `jpg`, `png` ou `webp`, nessa ordem.
- Chave: `fotos/profissional/${id}/${randomUUID()}.${ext}`, com `randomUUID` de `node:crypto`.
- `guardar` do bucket. Se lançar: 503 `Não foi possível guardar a foto.` Não abre transação e não apaga objeto nenhum.
- Transação: `select foto_chave from profissional where id = $1 for update`. Zero linhas: rollback, `apagar` da chave nova, 404 `Profissional não encontrado.` Se esse `apagar` lançar, `console.error` com a chave nova e `erro.message`, e a resposta continua 404.
- `update profissional set foto_chave = $1 where id = $2`. O `update` da ficha nas linhas 189–196 de `profissionais.service.ts` não ganha `foto_chave`. O PATCH não mexe na coluna. `corpoProfissional` não ganha `foto` nem `fotoUrl`. Chave desconhecida no JSON continua descartada pelo Zod.
- `update profissional set foto_chave = $1 where id = $2` e commit. Se o update ou o commit falhar: rollback, `apagar` da chave nova, 503 `Não foi possível guardar a foto.` Falha desse `apagar` só vai para `console.error`.
- A auditoria sai depois do commit, no mesmo lugar do `for (const mudanca of mudancas)` que fecha `atualizarProfissional`, medido nas linhas 265–267 de `51087a9`. Exportar `gravarAuditoria` (hoje privada, linhas 439–452) e chamá-la de `foto.ts`. `campo` é `foto_chave`, `valor_anterior` é a chave lida ou null, `valor_novo` é a chave nova. `acao` continua a que `gravarAuditoria` já fixa no SQL, `editar` (linha 448), inclusive na primeira foto depois da criação: a criação tem o próprio insert `acao = 'criar'` e a foto não abre ação nova. CPF e CNS continuam fora. Se esse insert lançar, a chave nova já está gravada, o objeto antigo não é apagado e a resposta é o erro do insert, não o 503. Não criar outra função de insert.
- Se a auditoria passou e a chave anterior não é null e é diferente da nova, `apagar` dela. Se lançar: `console.error` com essa chave e `erro.message`. A resposta continua 200 e `foto_chave` fica na chave nova.
- `console.error` não recebe o buffer, a senha, `S3_ACCESS_KEY` nem `S3_SECRET_KEY`.

A resposta 200 é a ficha do GET por id, com `fotoUrl`, sem `senhaTemporaria`.

### Leitura da foto

`FichaProfissional` ganha `fotoUrl: string | null`. `ResumoProfissional` não ganha. O `select` da lista não inclui `foto_chave`. O `select` da ficha inclui `p.foto_chave` e não coloca essa chave no objeto. `foto_chave` null vira `fotoUrl: null` sem chamar o bucket. Com chave, `url(chave)`. Se `url` lançar, `fotoUrl` é null, o GET/POST/PATCH continua 200 e `console.error` recebe a chave. O POST de criação, com chave null, devolve `fotoUrl: null` sem o adaptador.

`obterProfissional` e `atualizarProfissional` ganham um argumento posicional novo `arquivos: PortasArquivo`, **depois dos argumentos que já têm** — `obterProfissional(autorizacao, id, deps, arquivos)` e `atualizarProfissional(pedido, deps, esquema, arquivos)`. `arquivos` não entra em `Dependencias` (`{ pool, portas }` não muda), por isso `criarProfissional` não ganha nada. Quem muda de chamada: `profissionais.controller.ts` linhas 47 e 58 passam `this.arquivos` no fim, e `escutarFicha` em `services/api/test/profissionais.test.ts` passa o falso nas linhas 1006 e 1008. O falso mora no teste, é `{ guardar: async () => {}, apagar: async () => {}, url: async (chave: string) => chave + "?X-Amz-Expires=300" }`, e `criarProfissional` e `listarProfissionais` continuam recebendo `deps` só.

`packages/api-client/src/profissionais.ts` ganha `enviarFotoProfissional(base, token, id, arquivo: File)`. O `fetch` usa `FormData` com o campo `foto` e o cabeçalho `authorization: Bearer ${token}`, o mesmo de `pedir` (linha 92 do mesmo arquivo) — sem ele o controller responde 403. Não define `content-type`: o browser escreve o boundary. O parse de erro copia o de `pedir`: objeto com `mensagem` string, senão `A API ainda não respondeu.`

### Bucket

`PortasArquivo` em `services/api/src/arquivos/portas.ts`:

```ts
export type PortasArquivo = {
  guardar(chave: string, bytes: Buffer, tipo: string): Promise<void>;
  apagar(chave: string): Promise<void>;
  url(chave: string): Promise<string>;
};
```

`services/api/src/arquivos/minio.ts` exporta `minioDeAmbiente(): PortasArquivo`. Dependências novas, só em `services/api`: `@aws-sdk/client-s3` e `@aws-sdk/s3-request-presigner`, instaladas com `pnpm add -F @todasaude/api`. Dois clientes, os dois com `region: "us-east-1"`, `forcePathStyle: true` e as credenciais `S3_ACCESS_KEY` / `S3_SECRET_KEY`. O de `guardar` e `apagar` usa `endpoint: process.env.S3_ENDPOINT`. O de `url` usa `endpoint: process.env.S3_PUBLIC_ENDPOINT ?? process.env.S3_ENDPOINT`. `guardar` é `PutObject` no bucket `fotos`, `ContentType` igual ao `mimetype` aceito. `apagar` é `DeleteObject` no mesmo bucket. `url` é `getSignedUrl` de `GetObject`, `expiresIn: 300`. Env ausente na hora da chamada faz o método lançar `Error`. O serviço traduz `guardar` nessa falha para o 503. `url` nessa falha vira `fotoUrl: null`.

`services/api/docker-compose.yml` ganha `S3_PUBLIC_ENDPOINT: http://127.0.0.1:9010`. `S3_ENDPOINT` continua `http://minio:9000`. Não cria bucket: `fotos` já existe. Não muda a imagem do MinIO.

`AppModule.register` ganha `arquivos: PortasArquivo` e o provider da string `todasaude.arquivos`, no mesmo formato de `PORTAS = "todasaude.portas"` em `services/api/src/auth/portas.ts` linhas 43–44. `main.ts` passa `minioDeAmbiente()`. O `ProfissionaisController` recebe o provider e repassa `arquivos` a `obterProfissional`, `atualizarProfissional` e `guardarFotoProfissional`. Token sem `gestao` e id fora do formato não chegam no `guardar`; uuid válido sem linha passa pelo `put` e o objeto novo é apagado no 404, como diz `Rota da foto`.

## File Change Summary

Já feito nas tasks 1 e 2 (medido em `51087a9`; a task 3 não reabre nenhum destes):

- ✅ `services/api/db/002_profissional_ficha.sql` — cria as colunas, os checks, as unicidades e troca o check do conselho.
- ✅ `services/api/src/db/migrate.ts` — a primeira chamada grava o `002`: junto com o `001` no banco vazio, e sozinho quando o `001` já está registrado.
- ✅ `packages/contracts/src/profissional.ts` — valida o corpo novo.
- ✅ `packages/api-client/src/profissionais.ts` — tipos da ficha, do resumo da lista e do corpo. A task 3 acrescenta `fotoUrl` e `enviarFotoProfissional`, abaixo.
- ✅ `services/api/src/profissionais/cbo.ts` — o tipo `conselho` inclui `CRF`. Nenhuma função nova de derivação.
- ✅ `services/api/src/profissionais/criar.ts` — insert e resposta de criação com a ficha nova; 409 de CPF e CNS antes da criação da conta de autenticação e também no `23505`, no lugar do 502.
- ✅ `services/api/src/profissionais/profissionais.service.ts` — seleção da lista sem a ficha civil; seleção do GET por id com `to_char` da data; update, diferenças sem CPF e sem CNS, e o `23505` do PATCH separado por constraint.
- ✅ `apps/gestao/app/globals.css` — tipografia, campo e botão de `documentos/prototipo/site-publico.html#login`: Inter, rótulo de 16px, controle de 44px, `.btn.primary` e `.btn.ghost`.
- ✅ `apps/gestao/app/administracao/layout.tsx` e `apps/gestao/app/cadastros/layout.tsx` — exportam `metadata` e envolvem `{children}` com `ShellAdministracao`, sem `"use client"`. `apps/gestao/app/layout.tsx` é só a raiz e não muda nesta task.
- ✅ `apps/gestao/app/cadastros/pacientes/shell-administracao.tsx` — a sanfona. A task 2 não move o arquivo.
- ✅ `apps/gestao/app/administracao/page.tsx` — o `h1` é Administração e a frase do painel permanece. Esta página não desenha o menu.
- ✅ `apps/gestao/app/textos.ts` — título da home, frase do painel e título do documento.
- ✅ `apps/gestao/test/administracao.test.ts` — prova esses três textos.
- ✅ `services/api/test/profissionais.test.ts` — `fichaValida` (linhas 23–32 de `cbdc573`; 24–54 em `51087a9`) já tem a ficha válida, e com ela os testes que fazem `parse` dessa constante. A task 3 só acrescenta os casos novos do plano de testes.

O que a task 3 muda:

- `apps/gestao/app/cadastros/profissionais/formulario.tsx` — campos novos no formulário, na grade de duas colunas, carga horária fora de `texto`, e a caixa de perfil no topo antes do CBO.
- `apps/gestao/app/cadastros/profissionais/[id]/page.tsx` — `setValor` copia a ficha nova e troca `null` por `""`; guarda de `seguindo` antes do PATCH; senha nas três linhas; foto ao abrir e upload depois do PATCH.
- `apps/gestao/app/cadastros/profissionais/novo/page.tsx` — guarda de `seguindo` antes do POST; as três linhas da senha depois do POST; upload depois do POST.
- `services/api/db/003_profissional_foto.sql` — acrescenta `foto_chave text` anulável.
- `services/api/src/db/migrate.ts` — `VERSAO_FOTO` e `caminhoDaFoto`; a primeira chamada grava o `003` depois do `002`.
- `services/api/src/arquivos/portas.ts` — o tipo `PortasArquivo` e a string `todasaude.arquivos`.
- `services/api/src/arquivos/minio.ts` — Put, Delete e URL pré-assinada no bucket `fotos`.
- `services/api/src/profissionais/foto.ts` — `guardarFotoProfissional`.
- `services/api/src/profissionais/foto-erro.ts` — `mensagemDeFoto` e o filtro `FotoErro`.
- `services/api/src/profissionais/profissionais.controller.ts` — `POST /profissionais/:id/foto`.
- `services/api/src/app.module.ts` e `services/api/src/main.ts` — o provider do bucket.
- `services/api/docker-compose.yml` — `S3_PUBLIC_ENDPOINT` para o browser.
- `services/api/package.json` e `pnpm-lock.yaml` — `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `multer` e `@types/multer`.
- `packages/api-client/src/profissionais.ts` — `fotoUrl` na ficha e `enviarFotoProfissional`.
- `services/api/test/profissionais.test.ts` — os casos novos do plano de testes (003, foto, filtro e rota).
- `planning/39-crud-profissional/tasks/3-perfil-foto.md` — a única task nova. O plano dela nasce em `/gm-plan-tasks`, não nesta spec.

## Migrations & compatibilidade

Aditiva. Não reescreve `001` e não apaga a linha já gravada. Colunas anuláveis porque a tabela já tem linhas: 1 em 9 dez 2026 e 42 em 14 dez 2026, todas com `cpf` preenchido (medido nesta sessão). POST e PATCH novos exigem a ficha; uma linha que ainda não passou por eles abre com `null`. Janela: o bootstrap deixa de voltar cedo e grava `002_profissional_ficha.sql`. Se o SQL falhar, a transação desfaz e a API não escuta, como o `001` já faz.

A foto é um terceiro arquivo, `services/api/db/003_profissional_foto.sql`, só com `alter table profissional add column foto_chave text`. Sem default, sem check, sem `not null`. Não edita `001_profissional.sql` nem `002_profissional_ficha.sql`. `migrate.ts` ganha `VERSAO_FOTO = "003_profissional_foto.sql"` e `caminhoDaFoto`, no mesmo par de caminhos de `caminhoDaFicha`. Depois do bloco do `002`, se o nome não está em `schema_migracao`, chama `aplicarArquivo`. A segunda chamada de `migrar` não grava o `003` de novo. As 42 linhas medidas em 14 dez 2026 ficam com `foto_chave` null. POST e PATCH da ficha não preenchem a coluna.

## Rollback

O rollback do `002`, abaixo, não desfaz a task 3. A task 3 já encontra o `002` aplicado.

Parar a API. Voltar o código da task 3 para `51087a91a3c3a69f4d561d34b9a069aba48712ec`. Apagar a linha `003_profissional_foto.sql` de `schema_migracao` e executar `alter table profissional drop column foto_chave`. Não dropar o bucket `fotos` e não apagar os objetos já gravados: a coluna que apontava para eles deixou de existir. Não subir de novo o binário da task 3, porque o boot chama `migrar` e reaplicaria o `003`. Não dropar colunas do `002`.

Rollback do `002`, se ainda for o caso da ficha e não da foto: parar a API. Voltar o código para `cbdc573` (a `main` antes do PR #45), que só conhece o `001`. Apagar a linha `002_profissional_ficha.sql` de `schema_migracao`. Dropar as colunas novas e recriar `profissional_conselho_check` sem `CRF`, com `CRFa`. Não subir de novo o binário desta feature: o boot chama `migrar` e reaplicaria o `002`. Não dropar `profissional`, `cbo`, `usuario` nem `001_profissional.sql`. Fichas editadas perdem os campos novos. CPF e CNS não estão na auditoria, então não há valor de documento para apagar lá. Não há dado de faturamento. Em 14 dez 2026 esse rollback do `002` apagaria a ficha das 42 linhas já medidas. Não usá-lo para desfazer só a foto.

## Verificação pós-deploy

No banco `todasaude`:

```sql
select column_name from information_schema.columns
where table_name = 'profissional' and column_name in ('cpf', 'cns', 'cnes', 'cnpj', 'carga_horaria');
select pg_get_constraintdef(oid) from pg_constraint where conname = 'profissional_conselho_check';
select count(*) from schema_migracao where nome = '002_profissional_ficha.sql';
select count(*) from profissional where cpf is null;
```

As cinco colunas existem, o check cita `CRF` e `CRFa`, a contagem da versão é 1. `select count(*) from profissional where cpf is null` devolve 0 nesta base em 14 dez 2026 — as 42 linhas já passaram pela ficha nova —, e a query fica como guarda de uma base que ainda não editou nenhuma linha. O critério 3 não depende dela: o teste `ficha sem os campos novos abre com nulo e aceita a ficha nova` cria a própria linha legada. O `POST /profissionais` usa a ficha válida do critério 1 com `cargaHoraria: 67` e o restante preenchido; a resposta é 400 `Carga horária acima de 66 horas.` e a contagem de `profissional` não sobe. Um corpo só com a carga não serve: o primeiro campo obrigatório ausente responderia antes.

Depois da task 3, no mesmo banco:

```sql
select count(*) from schema_migracao where nome = '003_profissional_foto.sql';
select is_nullable from information_schema.columns
where table_name = 'profissional' and column_name = 'foto_chave';
select count(*) from profissional where foto_chave is not null;
```

A contagem da versão é 1, `is_nullable` é `YES`, e antes de qualquer upload a contagem de chaves preenchidas é 0. Um upload de prova de um jpeg pequeno, com token `gestao`, responde 200. O `select foto_chave from profissional where id = '<id>'` devolve texto que começa com `fotos/profissional/<id>/`. O GET por esse id traz `fotoUrl` contendo `X-Amz-Expires=300` e não traz `foto_chave`. A lista não traz nenhum dos dois. Essa checagem é bloqueante: sem ela a task 3 não está provada em ambiente.

Receita do ambiente, medida em 14 dez 2026: a API roda no container `todasaude-api`, publicado em `4010:4010` — base `http://127.0.0.1:4010`; serviço de autenticação em `autenticacao:4020` — `http://localhost:4020`; MinIO em `todasaude-minio`, `0.0.0.0:9010->9000`, bucket `fotos`. O token sai de `POST http://localhost:4020/v1/sessoes` com `{"login":"gestao","senha":"gestao"}` — o campo `token` da resposta 201 — e vai no cabeçalho `authorization: Bearer …` de cada chamada da API. **Depois de `pnpm add multer @types/multer` e depois de trocar `S3_PUBLIC_ENDPOINT`, o container `todasaude-api` precisa ser recriado** (`docker compose up -d --build api`, a partir de `services/api/`): o `node_modules` e o ambiente do container não mudam sozinhos, e sem recriar o upload e a URL pré-assinada continuam respondendo com a imagem antiga.

O `FileInterceptor`, o filtro `FotoErro` e o ramo "sem arquivo → 400" do controller não têm prova unitária: o servidor do teste (`escutarFicha`, `services/api/test/profissionais.test.ts` linha 982 de `51087a9`) chama os services direto, sem Nest, sem interceptor, sem filtro e sem a rota `/foto`. A prova deles é o pós-deploy, e é bloqueante:

- `curl -X POST -H "authorization: Bearer $TOKEN" -F "foto=@grande.jpg" http://127.0.0.1:4010/profissionais/<id>/foto` com um arquivo **maior que 2000000 bytes** responde 400 `{"mensagem":"Foto inválida."}` — é o `LIMIT_FILE_SIZE` virando `PayloadTooLargeException` e o `FotoErro` respondendo. O `select foto_chave` não muda.
- O mesmo `curl` com `-F "outro=@grande.jpg"` — multipart **sem o campo `foto`** — responde 400 `{"mensagem":"Foto inválida."}` — é o `LIMIT_UNEXPECTED_FILE` virando `BadRequestException`, o mesmo `FotoErro`. `curl` sem `-F` nenhum também responde 400 `Foto inválida.`, pelo ramo do controller. Nos três casos nada é gravado.

## Plano de testes

Arquivo `services/api/test/profissionais.test.ts` da `main`. `fichaValida` (linhas 23–32 de `cbdc573`; 24–54 em `51087a9`) já ganhou a ficha válida do critério 1 na task 2, e com ela seguem verdes `recusa nome vazio e CBO que não tem seis dígitos` (linha 105 de `51087a9`) e `descarta papel enviado pelo cliente` (linha 126, com o `corpoProfissional.parse` na 127). Os testes que criam ou editam (`cria o profissional com senha temporária e recusa duplicata`, linha 253, e `abre, edita, troca a senha e conclui o primeiro acesso`, linha 500) usam essa ficha e afirmam os campos novos na resposta. `semeia 83 CBOs e a segunda migração não duplica` (linha 69) continua verde. Depois da primeira chamada, `schema_migracao` tem uma linha `002_profissional_ficha.sql`; a segunda chamada não duplica essa linha nem o `001`. O caso `a lista não devolve a ficha civil` (linha 1051) entra no mesmo comando e cobre o critério 4. A task 2 não deixa esse caso nem o critério 4 fora do gate.

- `grava a ficha civil, o endereço e o vínculo` — critério 1. A resposta não tem `nomeMae` nem `rqe`. CBO `225130` grava `medicina` e `CRM`. GET por id não traz `senhaTemporaria`. `nascimento` volta `AAAA-MM-DD`, não um instante ISO. CNES `""` volta `null`. PATCH devolve a carga alterada e não grava auditoria de nascimento se a data não mudou. Trocar o CPF não grava `valor_anterior` nem `valor_novo` de `cpf`.
- `a lista não devolve a ficha civil` — critério 4. O GET da coleção, com dois profissionais, não contém as chaves civis do critério 4. O GET por id do mesmo registro contém `cpf`.
- `recusa cada mensagem da tabela de 400` — critério 2. Uma ficha válida, um campo alterado por linha da tabela, a `mensagem` daquela linha, e a contagem de `profissional` igual à de antes.
- `CPF e CNS repetidos respondem 409` — critério 2, na checagem prévia e num `23505` forçado no insert. O POST do `23505` apaga o login e não responde 502. O PATCH de CPF repetido não responde `Número de conselho já cadastrado.`
- `ficha sem os campos novos abre com nulo e aceita a ficha nova` — critério 3. O teste insere, com `conta_id` `teste-legado-1`, um `usuario` e um `profissional` só com as colunas do `001`, e apaga os dois no `finally`. O GET traz cada chave nova como `null`. O PATCH com a ficha do critério 1 e o GET seguinte devolvem essa ficha. Não usa a linha CRM que já está no banco.
- `a home se chama Administração` — task 1. `apps/gestao/test/administracao.test.ts` importa `textos.ts` com `node:test`, no estilo de `apps/paciente/test/inicio.test.ts`. Prova `tituloHome`, `fraseHome` e `tituloDocumento`. Comando, a partir de `toda-saude-municipal-ia`: `node --experimental-strip-types --test apps/gestao/test/administracao.test.ts`. O menu não tem teste de browser: o contrato visual é `prints/administracao-home.png`.
- `check do conselho aceita CRF e recusa sigla fora da lista` — na mesma transação que dá `rollback`, o teste insere o próprio `usuario` e `profissional` (CBO `225130`), `update` para `CRF` passa, `update` para `FOO` falha, e a linha CRM medida não entra. A derivação de `223810` continua `CRFa`. Nenhum código do CSV deriva `CRF`.
- `a terceira migração não duplica` — critério 6, schema. Depois de `migrar`, `schema_migracao` tem uma linha `003_profissional_foto.sql`. A segunda chamada não duplica. `CHAVES_CIVIS` ganha `fotoUrl`. Não ganha `foto_chave`: o GET legado precisa de `fotoUrl === null`, e `foto_chave` não pode existir no JSON (`"foto_chave" in ficha` é false). O mesmo `in` vale para cada item da lista.
- `grava a foto e a lista não a devolve` — critério 6. Cria o profissional, chama `guardarFotoProfissional` com um `Buffer` de 1 byte e `mimetype` `image/jpeg`, depois png e webp. A chave guardada no falso começa com `fotos/profissional/` seguido do id daquele profissional, uma barra, um uuid de `randomUUID` e a extensão. O GET por id traz `fotoUrl` com `X-Amz-Expires=300` e não traz `foto_chave`. A lista não traz os dois. A auditoria tem `campo = 'foto_chave'`. O POST da ficha, sem essa chamada, deixa `foto_chave` null e `fotoUrl` null.
- `recusa foto inválida` — critério 6. `image/gif`, buffer de comprimento 0 e buffer de comprimento `2_000_001` respondem 400 `Foto inválida.` O falso não recebe `guardar`. A chave anterior permanece. `mensagemDeFoto` de um `new PayloadTooLargeException()` e de um `new BadRequestException()` é `Foto inválida.`; de um `new Error("x")` é `undefined`. `MulterError` não entra no teste: o `transformException` do Nest o converte antes do filtro.
- `bucket fechado não troca a foto` — critério 6. O falso lança em `guardar`. A resposta é 503 `Não foi possível guardar a foto.` e `foto_chave` não muda. `apagar` que lança depois de um `guardar` bem-sucedido não muda o 200: `foto_chave` fica na chave nova.
- `quem não é gestao e quem não existe` — 403 `Sem permissão para cadastrar profissional.` sem `guardar`. Id que não é uuid e uuid sem linha: 404 `Profissional não encontrado.` sem deixar objeto. No 404 depois do `guardar`, o falso registra `apagar` da chave nova.
- Critério 5 não tem teste de browser. A prova é o estilo e a ordem cravados em Perfil e foto. O mesmo vale para a frase da senha na criação: o teste de API continua vendo `senhaTemporaria` no POST; a ordem na tela é a desta spec.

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
- `apagarUsuario` que falha no `23505` continua 502. Descartado: responder 409 com a conta de autenticação ainda criada.
- O critério 4 e o teste `a lista não devolve a ficha civil` entram no gate da task 2. Descartado: deixar a task cobrir só os critérios 1 a 3.

- CPF e CNS são conferidos antes da criação da conta de autenticação. Descartado: conferir só depois da criação da conta de autenticação e apagar o usuário no 409.
- CPF e CNS não entram na auditoria. Os outros campos novos entram. Descartado: gravar o documento em `valor_novo` e apagar a trilha no rollback.
- Em 14 dez 2026 Eddie pediu a caixa com fundo e a foto no bucket desta versão. A API grava no MinIO que já sobe com o compose. Descartado: um microserviço de arquivo e meter o binário no JSON da ficha.
- A caixa fica no topo, antes do CBO, com fundo `#f0fdfa` e borda `#e2e8f0`. Etnia continua em Identificação. Descartado: deixar nascimento, sexo e cor onde a task 2 os pôs.
- O upload é a segunda requisição, depois do POST na criação e depois do PATCH na edição. Descartado: enviar o arquivo no mesmo JSON e enviar a foto antes de existir `id`.
- A foto é opcional. Sem arquivo não há upload e a chave não zera. Não há botão de remover. Descartado: apagar a foto quando o input vem vazio.
- O erro do profissional continua `{ mensagem }`. `Foto inválida.` no 400 e `Não foi possível guardar a foto.` no 503. Descartado: o `{ erro: "foto_invalida" }` da spec do paciente.
- A chave é `fotos/profissional/{id}/{uuid}.{ext}` no bucket `fotos`. Descartado: `fotos/{id}/…`, que é a chave do paciente na spec da #24.
- A URL pré-assinada usa `S3_PUBLIC_ENDPOINT` `http://127.0.0.1:9010` porque `S3_ENDPOINT` é `http://minio:9000` e o browser não resolve `minio`. Put e Delete continuam no endpoint interno. Descartado: assinar com o hostname interno.
- O teste chama um `PortasArquivo` falso e não espera o MinIO. A prova contra o bucket real é a verificação pós-deploy. Descartado: o teste abrir `http://minio:9000`.
- Se `url` lança, o GET, o POST e o PATCH da ficha continuam 200 com `fotoUrl: null`. Descartado: 503 que esconde a ficha.
- A auditoria da chave sai depois do commit, como a dos outros campos. Descartado: abrir uma transação diferente da ficha só para a foto.
- A task 3 entra nesta branch. "Exatamente duas tasks" vale para o que foi pedido em 13 dez. Descartado: abrir outra branch ou fatiar épico. A emenda cabe numa task.
- O rollback da foto volta para `51087a9` e só dropa `foto_chave`. Descartado: voltar a `cbdc573`, que apagaria a ficha das 42 linhas.
- Em 14 dez 2026 `multer` e `@types/multer` entram em `services/api/package.json`. O `require.resolve("multer")` falha neste pnpm isolado (medido), e `@types/multer` é o que dá a tipagem `Express.Multer.File` ao `@UploadedFile()` — `services/api/node_modules/@types/` hoje só tem `node` e `pg`, e `tsconfig.json` não tem `types`. Descartado: depender do `require.resolve` para nomear `MulterError` no `foto-erro.ts`, porque o `transformException` do Nest converte a exceção antes do filtro e `instanceof MulterError` nunca é verdade (medido em 15 dez 2026) — o filtro passa a casar os tipos que o Nest produz, `PayloadTooLargeException` e `BadRequestException`. A mesma versão `2.5.0` já está no lockfile pelo platform-express, então `pnpm add multer@2.5.0` não traz uma segunda cópia.

## Coding Standards

TypeScript no estilo dos arquivos da edi2117/toda-saude#13 na `main`. Mensagem de erro em português, no corpo `{ mensagem }`, via `ErroHttp`. Não criar módulo, rota, tabela de vínculo nem campo de papel solto. Não renomear a pasta `apps/gestao` nem o papel `gestao`. Não criar task nem ficha de pacientes, campanhas, protocolos ou unidades. Não editar `001_profissional.sql`. Não implementar em cima da árvore `adaptadores/` da `feat/12`: ela não está em `cbdc573` nem em `51087a9`. Não devolver a ficha civil em `GET /profissionais`. Não apagar a revelação única da senha nem o botão de nova senha. Não criar microserviço de arquivo, não editar `002_profissional_ficha.sql` e não commitar arquivo que já estava sujo fora da File Change Summary. Não devolver `foto_chave` no JSON. Não usar `{ erro }` no profissional.

## Pareceres do painel

Painel em 13 dez 2026, executor `cursor-task` (substituto; Claude CLI indisponível). Spec sensível: dado e migration. Nenhum achado de alta ficou em aberto entre papéis.

| Papel | Executor | Veredito | Para onde foi o achado |
| --- | --- | --- | --- |
| produto | cursor-task | Aprovar com ajustes | pm-1 aplicado no texto dos critérios e no card: nome da mãe e RQE continuam de fora, como a tela de 13 dez já decidiu. pm-2 não aplicado: `CRF` permanece só no check, porque nenhum CBO do CSV deriva farmácia. pm-3 aplicado no critério 4, na parte da tela. pm-4 não aplicado: continuam duas tasks, corte já pedido. |
| arquiteto | cursor-task | Aprovar com ajustes | arq-1 aplicado: revelação única e botão de nova senha permanecem. arq-2 aplicado: a casca sai de `page.tsx` e fica em `layout.tsx`. arq-3 aplicado: CPF e CNS são checados antes da criação da conta de autenticação. arq-4 aplicado junto com seg-1. arq-5 não aplicado: a auditoria depois do commit já é o desenho da #13; este card não muda a transação dela. |
| segurança | cursor-task | Aprovar com ajustes | seg-1 aplicado: a lista devolve o resumo do critério 4. seg-2 aplicado: CPF e CNS não entram na auditoria. seg-3 não aplicado: o check SQL continua sendo só dígitos; o verificador do CPF fica no Zod, como a tabela de 400 já diz. seg-4 não aplicado: o smoke da carga 67 precisa do resto da ficha válido para chegar nessa mensagem, e o 400 não grava. |

Segunda rodada em 13 dez 2026, executor `cursor-task` (substituto; Claude CLI indisponível). Spec sensível: dado e migration. Nenhum achado de alta de produto ou segurança ficou contestado.

| Papel | Executor | Veredito | Para onde foi o achado |
| --- | --- | --- | --- |
| produto | cursor-task | Aprovar com ajustes | pm-1 não aplicado: `CRF` continua só no check; o CSV não deriva farmácia. pm-2 não aplicado: o critério 4 já descreve a tela, e o contrato visual segue os prints, sem teste de browser. pm-3 não aplicado: «devolve» é a resposta da API; a tela aprovada não mostra papel nem conselho. pm-4 não aplicado: os quatro grupos de espera estão no layout aprovado e não ganham ficha. |
| arquiteto | cursor-task | Refazer | arq-1 aplicado: a primeira chamada de `migrar` grava o `002` no banco vazio e no banco que já tem o `001`. arq-2 aplicado: o rollback volta o código para `cbdc573` e não sobe esta feature de novo. arq-3 aplicado: a sanfona fica em `ShellAdministracao`; `layout.tsx` não ganha `"use client"`. arq-4 aplicado: `apagarUsuario` que falha continua 502. arq-5 aplicado: o dia de São Paulo sai de `Intl.DateTimeFormat`. arq-6 não aplicado: a auditoria depois do commit continua o desenho da #13. |
| segurança | cursor-task | Aprovar com ajustes | seg-1 aplicado: a task 2 passa a cobrir o critério 4 e o teste `a lista não devolve a ficha civil`. seg-2 não aplicado: CPF e CNS ficam fora da auditoria; os outros campos novos continuam nela, como a rodada anterior já fechou. |

