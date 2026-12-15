# Filtrar profissionais por nome, CPF, unidade e papel — Spec

Sem busca, achar uma pessoa na lista é folhear páginas de 20. Quem cadastrou pediu filtrar por nome, CPF, unidade e papel.

## References

- Card: [#43](https://github.com/edi2117/toda-saude/issues/43) — repo `edi2117/toda-saude`
- Lista sem CPF na coleção: [#39](https://github.com/edi2117/toda-saude/issues/39), critério 4 de `planning/39-crud-profissional/spec.md`

## Execution

- Repo: `edi2117/toda-saude` (working dir `toda-saude-municipal-ia/`)
- Base branch: `feat/39-crud-profissional`
- Feature branch: `feat/43-filtrar-profissionais`
- Motivo da base: não existe branch `dev`. `origin/HEAD` é `main`, medido em 14 dez 2026, e `main` ainda lista a ficha inteira sem paginar. O PR da #43 aponta para `feat/39-crud-profissional`, não para `main`. A branch da #43 só é criada quando a lista de 20 já estiver num commit de `feat/39-crud-profissional`. O `RESUMO` do commit `51087a9` (linhas 88–93) já não seleciona `cpf`; a linha 99 desse blob é o `FICHA`, que seleciona `p.cpf` de propósito. A lista de 20 está só na árvore de trabalho: `page.tsx` nesse commit não tem `TAMANHO_PAGINA`. Sem o commit dessa lista, a #43 não começa. Ela não reimplementa a paginação nem a ficha, e o rollback dela não desfaz a #39.

## Requisitos & critérios de aceite

A lista continua em páginas de 20. O JSON de cada item continua só com `id`, `nome`, `email`, `cbo`, `papel`, `conselho`, `numeroConselho`, `ufConselho`, `unidade`, `equipe`, `microarea` e `situacao`. Quem não é `gestao` continua 403. A ordem continua `nome`, depois `id`.

1. Dado um token `gestao` e a lista já carregada, quando a pessoa digita um texto e confirma com o botão Buscar ou com Enter, então a API recebe `GET /profissionais?q=` com esse texto aparado e a tela mostra só quem casa, em páginas de 20, contadas sobre esse resultado, de volta à página 1. Digitar sem confirmar não dispara consulta e não muda a página.
2. Dado o campo de busca vazio ou só com espaços, quando a pessoa confirma, então a lista volta a mostrar todos os profissionais, de 20 em 20. Sem `q`, com `q` vazio ou com `q` só de espaços, a API devolve a coleção inteira.
3. Dado um CPF guardado só com 11 dígitos, quando a busca confirmada, tirando ponto, traço e espaço, fica só com dígitos e esses dígitos são 3 ou mais, então acha o profissional cujo CPF contém esses dígitos, e o JSON da lista não tem a chave `cpf`. `529.982` e `529982` casam o mesmo trecho. Um ou dois dígitos, ou texto com letra (`UBS 1`, `ana`, `1`), não consultam o CPF: casam por trecho em nome, unidade ou papel. `médico` não acha `medicina`. O trecho ignora maiúsculas e acento: `joao` e `JOÃO` acham `João`. Abrir a ficha e voltar mostra a coleção inteira: a busca não fica na URL, como a página da lista já não fica.
4. Dado o resultado da busca, quando ninguém casa, então a tabela mostra `Nenhum profissional encontrado.` e a paginação some. Quando não existe profissional nenhum e a busca está vazia, a frase continua `Nenhum profissional cadastrado.`

## Premissas medidas

- Não existe branch `dev`; `origin/HEAD` é `main`. Comando: `git branch -a` e `git rev-parse --abbrev-ref HEAD` em `toda-saude-municipal-ia`, 14 dez 2026. Resultado: HEAD `feat/39-crud-profissional`; `main` e `origin/main` existem; `dev` não.
- A lista na árvore de trabalho pagina de 20, sem campo de busca, e o scroll horizontal está no `div` da tabela, fora do rodapé. Arquivo lido nesta sessão: `apps/gestao/app/cadastros/profissionais/page.tsx` linhas 14–15 (`COLUNAS`, `TAMANHO_PAGINA = 20`), 28–29 (`pagina`, `lista`), 80–82 (card e `overflow-auto`), 124–129 (rodapé fora desse `div`).
- `GET /profissionais` não lê query. Arquivo lido nesta sessão: `services/api/src/profissionais/profissionais.controller.ts` linhas 40–42.
- O `RESUMO` não seleciona `cpf`, nem na árvore de trabalho nem no commit `51087a9`. Prova relida no planejar, 14 dez 2026: `git show 51087a9:services/api/src/profissionais/profissionais.service.ts` linhas 88–93 (o `select` do `RESUMO` não tem `p.cpf`); `listar` nas linhas 107–113; `resumoDe` nas linhas 352–367 não copia `cpf`. A linha 99 desse blob é o `FICHA`, que seleciona `p.cpf`. A frase anterior, que punha essa linha dentro do `RESUMO`, estava errada.
- O cliente da lista não tem `cpf` no tipo do resumo. Arquivo lido nesta sessão: `packages/api-client/src/profissionais.ts` linhas 3–16 e 112–114.
- Papéis derivados do CBO: `medicina`, `enfermagem`, `odontologia`, `apoio`. Arquivo lido nesta sessão: `services/api/src/profissionais/cbo.ts` linhas 1–22. A coluna da lista imprime `ficha.papel` cru (`page.tsx` linha 112).
- Postgres local `todasaude` em `127.0.0.1`, 14 dez 2026. `select count(*)` em `profissional`: 42 linhas, 42 com `cpf` casando `^[0-9]{11}$`, 0 vazio. `papel`: medicina 20, enfermagem 11, apoio 11, odontologia 0. `pg_extension`: `plpgsql` e `postgis`. `unaccent` ausente. `datcollate`: `en_US.utf8`. Versão `16.9`. Nomes, unidades e papéis fora de NFC: 0 (`normalize(..., NFC)`).
- `apps/gestao/package.json` não tem script `test`. Os testes de profissional são `node --test` em `services/api/test/profissionais.test.ts`, com o servidor de teste em `escutarFicha` (linhas 982–1000), que hoje descarta a query string.

## Technical Overview

A tela manda o texto só quando a pessoa confirma. A API filtra no Postgres e devolve o mesmo resumo de hoje, sem `cpf`. A paginação de 20 continua na tela, sobre o array que voltou. Acento e maiúsculas saem com `lower` + `translate` nos dois lados da comparação. Não instala `unaccent` e não altera schema.

## Implementation Details

### API

`listarProfissionais` passa a receber o terceiro argumento `busca: unknown`. A primeira coisa é `exigirGestao`. Sem token, continua 401 `Sessão inválida.` mesmo que `busca` seja array. Quem não é `gestao` continua 403. Só depois disso: `busca` que não é `undefined` nem `string` é `ErroHttp(400, "Busca inválida.")`. O controller repassa `q` como veio, inclusive array.

String passa por `normalize("NFC")` e depois `trim`. Ausente, vazia ou só espaços devolve o `RESUMO` inteiro, `order by u.nome, p.id`, mapeado por `resumoDe`.

Texto com mais de 200 caracteres: `ErroHttp(400, "Busca aceita no máximo 200 caracteres.")`.

Do texto, tirar `.`, `-` e espaço. Se o que sobra casa `/^\d{3,}$/`, o filtro é só:

```sql
where p.cpf like '%' || $1 || '%'
```

`$1` são esses dígitos. Não usa `nome`, `unidade` nem `papel` nesse ramo. `cpf` nulo não casa. Um ou dois dígitos não entram neste ramo.

Nos outros casos, o filtro é por trecho em `u.nome`, `p.unidade` e `p.papel`, com o texto já em NFC e aparado (espaços internos permanecem; não se junta espaço duplo). Antes de vincular, escapar `\`, `%` e `_` do texto com contrabarra. Os dois lados passam por `lower` e por `translate` com exatamente estes mapas, minúsculos:

- de: `áàâãäéèêëíìîïóòôõöúùûüçñ`
- para: `aaaaaeeeeiiiiooooouuuucn`

```sql
translate(lower(normalize(coluna, NFC)), '<de>', '<para>')
  like '%' || translate(lower(normalize($1, NFC)), '<de>', '<para>') || '%' escape '\'
```

No código JavaScript o `escape` do SQL é o literal `'\\'`, que o Postgres recebe como `ESCAPE '\'`.

As três colunas entram com `or`. O texto do usuário só entra como parâmetro `$1`. Os mapas são constantes do código, não entrada.

`GET /profissionais` lê `@Query("q")` e passa o valor ao serviço sem converter. Esta entrega não acrescenta `Logger`, interceptor nem middleware que escreva `req.url` ou `q`. O Nest desta API não loga a requisição hoje.

O cliente `listarProfissionais(base, token, busca?: string)` chama `/profissionais` quando `busca` é ausente ou só espaços, e `/profissionais?q=` mais `encodeURIComponent` do texto aparado nos outros casos. O tipo `ResumoProfissional` não ganha campo.

### Tela

Em `apps/gestao/app/cadastros/profissionais/page.tsx`, um `<form>` é o primeiro filho do `Card`, com `shrink-0`, fora do `div` `ref={lista}` e fora do `CardFooter`. O scroll horizontal continua só nesse `div`.

O formulário tem um rótulo visível `Busca` (`htmlFor="busca"`), um input controlado `id="busca"` `name="q"` `autoComplete="off"` `maxLength={200}` `placeholder="Nome, CPF, unidade ou papel"`, um texto visível `Papel: medicina, enfermagem, odontologia ou apoio.` e um `Button` `type="submit"` com o texto `Buscar`. Enter submete porque o botão é submit. O botão fica `disabled` enquanto a consulta daquela confirmação não voltou.

Estado: `rascunho` (o que está digitado) e `aplicada` (`string | null`, `null` até a primeira confirmação). `onChange` só atualiza `rascunho`. No submit: `preventDefault`, aparar `rascunho`, `setPagina(1)`, gravar esse texto em `aplicada`, pedir a lista com ele (ou sem `q` se ficou vazio) e `lista.current.scrollTop = 0`. Não apagar o rascunho.

A carga inicial continua sem `q`. Uma resposta que não é a da confirmação mais recente é ignorada. Falha nessa consulta, com a lista já na tela, não muda `aplicada` nem as linhas: o alerta é exatamente `Não foi possível buscar. A lista abaixo é a da consulta anterior.` Falha na carga inicial, com `fichas === null`, continua no lugar da página, como hoje.

A fatia, o contador `1–20 de N` e os botões de página usam o array que a última consulta bem-sucedida devolveu. `irPara` não pede a API de novo. Com `aplicada` não vazia, um texto fora da área que rola diz `Resultados para “{aplicada}”.` Com texto aplicado não vazio e zero linhas: a célula mostra `Nenhum profissional encontrado.` Com busca vazia e zero linhas: `Nenhum profissional cadastrado.` Não há botão Limpar: apagar o campo e confirmar devolve todos. `total === 0` continua sem o `CardFooter`.

A URL da página não ganha o texto. Recarregar mostra a coleção inteira.

### Testes

Em `services/api/test/profissionais.test.ts`, `escutarFicha` deixa de descartar a query: em `GET /profissionais`, lê `q` de `req.url` e passa para `listarProfissionais`. Os casos criam profissionais com `keycloak_id` no prefixo `teste-filtro43-` e, no `finally`, apagam auditoria, profissional e usuário com o mesmo `delete` que o arquivo já usa para `teste-ficha-%`, trocando o prefixo. Afirmam por `id` (a base local já tem outras linhas). Cada item da lista afirma `!("cpf" in item)`.

- `q` ausente, `q=` e `q` só de espaços devolvem a coleção e incluem o profissional criado.
- Nome `Zzfiltro43 João`: `q=joao`, `q=JOÃO` e `q=João` incluem o id; `q=medico` não inclui.
- Unidade contendo `UBS 1` e outro profissional cujo CPF tem o dígito `1`, nome e unidade sem `UBS 1`: `q=UBS 1` inclui o primeiro dos dois e não o segundo.
- CPF único: `q` com ponto e traço no meio desses dígitos inclui o id, e o JSON não tem `cpf`.
- Papel `medicina` contra outro de papel `enfermagem`, nomes e unidades sem o trecho `med`: `q=med` inclui o de medicina e não o de enfermagem.
- Nome `Zzfiltro43 Porcento`: `q=%`, `q=_` e `q=\` não incluem o id. Nome `Zzfiltro43 Under_score`: `q=under_score` inclui o id. `q=zzfiltro43` inclui os dois, e o de nome `Zzfiltro43 Ana` vem antes do `Zzfiltro43 Bruno`.
- `q` com 201 caracteres depois de aparar: 400 `Busca aceita no máximo 200 caracteres.`
- `q=1`, com um profissional cuja unidade contém `1` e outro cujo CPF contém `1` mas nome, unidade e papel não contêm `1`: inclui o primeiro e não o segundo.
- Token `gestao` e `busca` array: 400 `Busca inválida.` Sem token e `busca` array: 401 `Sessão inválida.`

## File Change Summary

- `services/api/src/profissionais/profissionais.controller.ts` — `GET /profissionais` lê `q` e repassa ao serviço, que autentica antes de rejeitar o tipo.
- `services/api/src/profissionais/profissionais.service.ts` — `listarProfissionais` ganha `busca` e os dois `where`.
- `packages/api-client/src/profissionais.ts` — terceiro argumento opcional e a query `q`.
- `apps/gestao/app/cadastros/profissionais/page.tsx` — formulário Busca fora da área que rola; a página de 20 usa o array filtrado.
- `services/api/test/profissionais.test.ts` — `escutarFicha` encaminha `q` e os casos acima.

Nenhum arquivo novo.

## Migrations & compatibilidade

N/A — não muda tabela, coluna nem extensão. `unaccent` não está instalado e não será criado. `GET /profissionais` sem `q` devolve a mesma coleção de hoje.

## Rollback

Reverter os commits desta branch que só tratam da busca. Não reverter a #39. Nada é gravado nem apagado em `profissional`, então não há script de restauração.

## Verificação pós-deploy

Não há deploy nesta entrega. No ambiente em que a API subiu, com token `gestao`: `GET /profissionais?q=` seguido de um trecho de 3 ou mais dígitos de um CPF de teste (com ponto) devolve essa pessoa, cada item tem as doze chaves do resumo e nenhuma tem `cpf`. `GET /profissionais?q=1` não devolve pessoa só porque o CPF contém `1`. Nenhum arquivo em `services/api/src` registra `q` nem a URL da requisição.

## Plano de testes

`node --test services/api/test/profissionais.test.ts` a partir da raiz `toda-saude-municipal-ia`. Os casos da seção Testes cobrem os critérios 1 (o filtro que a confirmação dispara), 2 (vazio devolve todos), 3 (CPF a partir de 3 dígitos, trecho, acento, papel, um dígito não varre CPF) e 4 no que é dado (zero linhas quando o texto não casa). A gestão não tem suíte (`package.json` sem `test`). Na validação em dev, em `/cadastros/profissionais`: digitar sem Buscar não muda a lista; Buscar reduz às páginas de 20 do resultado; zero pessoas mostra `Nenhum profissional encontrado.`; o formulário fica fora da área que rola na horizontal; abrir uma ficha e voltar mostra todo mundo; com a API parada, o alerta é `Não foi possível buscar. A lista abaixo é a da consulta anterior.` e as linhas de antes permanecem.

## Technical Decisions

- Filtro no servidor, não no navegador. O CPF não viaja no JSON da lista. Descartado: baixar o CPF escondido e filtrar na tela.
- Casa por trecho, sem diferenciar maiúsculas. Descartado: só o início do campo, e o texto inteiro.
- Ponto, traço e espaço saem do CPF. O CPF só entra quando o que sobra são dígitos. Descartado: exigir os 11 dígitos crus; procurar no CPF qualquer número misturado a letra.
- Acento ignorado com `lower` + `translate`, sem extensão. Descartado: manter o acento; criar `unaccent`.
- Papel casa com a palavra da coluna (`medicina`, `enfermagem`, `odontologia`, `apoio`). Descartado: sinônimos como médico, enfermeiro e dentista.
- A consulta sai no Buscar ou no Enter. Descartado: consultar a cada letra.
- Zero resultados diz `Nenhum profissional encontrado.` Descartado: `Nenhum resultado para essa busca.`
- A paginação continua na tela, de 20, sobre o array inteiro que a API devolveu. A API não pagina. É o que a lista já faz.
- O ramo do CPF exige 3 dígitos ou mais. Um ou dois dígitos procuram em nome, unidade e papel. Descartado: `q=1` varrer todo CPF; misturar o dígito ao CPF quando o texto tem letra.
- Abrir a ficha e voltar perde a busca. A paginação já é estado da tela e também se perde. Descartado: gravar `q` na URL da página.
- O PR aponta para `feat/39-crud-profissional`. Quando a #39 entrar em `main`, a #43 é rebaseada com `git rebase --onto main feat/39-crud-profissional` e o PR passa a apontar para `main`. O rollback passa a ser reverter o commit da #43. Descartado: abrir contra `main` agora e levar a #39 inteira.
- Um texto só, com `or` entre nome, unidade e papel. Descartado: exigir que cada palavra case ao mesmo tempo.
- `médico` não vira `medicina`. A tela avisa as quatro palavras do papel. Descartado: sinônimos e um select de papel.
- Leitura de CPF, na ficha ou na busca, não grava auditoria nesta entrega. `q` fica no `GET`. Não há proxy neste repo. Um proxy futuro não pode gravar a query de `/profissionais`. Descartado: `POST` e mascarar log que esta API não tem.
- `q` segue em `GET`, que é a lista de hoje. A API não loga a query. Descartado: `POST /profissionais/busca` e auditoria de cada busca. Gestão já lê o CPF na ficha.

## Coding Standards

Seguir o serviço, o cliente e a página como estão. Sem biblioteca nova, sem Zod para um único query param, sem campo novo no resumo, sem mudar ficha, convite, inativação nem a lista de pacientes.

## Pareceres do painel

Rodada `spec-feature-2d85aa23c64b-20261214T202639` e rodada `spec-feature-6a5a774fc138-20261214T202852`. Executor `claude` nos três papéis. Estado `ok`. Nenhum achado `alta`.

| Papel | Achado | Severidade | Destino |
| --- | --- | --- | --- |
| produto, arquiteto | A #43 depende da lista da #39 ainda não commitada | média | Aplicado: a branch só nasce depois do commit em `feat/39-crud-profissional`, e o PR não aponta para `main` agora |
| produto | A busca se perde ao abrir a ficha | média | Não aplicado como URL ou `sessionStorage`. A paginação já se perde do mesmo jeito. Ficou explícito no critério 3 |
| produto | `médico` não acha `medicina` | média na 2ª rodada; arquiteto contra | Aplicado só o aviso na tela. O mapa de sinônimos continua descartado, como quem pediu escolheu |
| produto | Busca só com números não olha unidade | baixa | Aplicado: 1 ou 2 dígitos procuram nome, unidade e papel; CPF só a partir de 3 |
| produto | Frase de erro ambígua depois de falha | baixa | Aplicado: alerta `Não foi possível buscar. A lista abaixo é a da consulta anterior.` |
| arquiteto, segurança | `q` que não é string respondia 400 antes da sessão | média / baixa | Aplicado: `exigirGestao` primeiro; array com token é 400, sem token é 401 |
| arquiteto | `translate` não cobre NFD | baixa, depois média | Aplicado: `normalize(..., NFC)` no texto e nas colunas. Premissa: 0 linhas fora de NFC em 14 dez 2026. A gravação não muda |
| segurança | CPF na query string | média | Não aplicado como `POST`. A API não loga `q`. Risco de um proxy futuro ficou na decisão |
| segurança | Trecho de CPF sem auditoria | baixa | Não aplicado. Gestão já abre o CPF na ficha. Sem trilha nova nesta entrega |
| arquiteto | Escape de `_` e `\` | baixa | Aplicado nos testes e no literal JS `'\\'` |
| produto | AND entre palavras; menos testes | baixa | Não aplicado. Um texto, `or` entre os três campos; os testes ficam |
| produto | A tela não mostra que a lista está filtrada | média, 3ª rodada | Aplicado: `Resultados para “{aplicada}”.` fora da área que rola |
| produto | Três dígitos não procuram unidade; não há botão Limpar | baixa, 3ª rodada | Não aplicado. CPF a partir de 3 dígitos foi a escolha; limpar é apagar o campo e confirmar |
| arquiteto | Casos não limpavam a base; rollback de um commit só | média / baixa, 3ª rodada | Aplicado: `finally` com prefixo `teste-filtro43-`; rollback só dos commits da busca |
| segurança | CPF no GET e log fora de `services/api/src` | média / baixa, 3ª rodada | Não aplicado como `POST`. Sem logger novo. Proxy futuro continua fora deste repo |
