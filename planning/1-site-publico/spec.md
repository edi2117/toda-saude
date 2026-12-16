# Site público da Gestão de Saúde — Spec

## References

- Card: [#1](https://github.com/edi2117/toda-saude/issues/1) — repo `edi2117/toda-saude`
- PRD: não há
- Protótipo: `documentos/prototipo/site-publico.html` (workspace Toda Saúde; repo `edi2117/health_promotion`)
- Prints: `documentos/prototipo/telas/{home,login,cadastro,quem-somos}.png`
- Visual já pedido no #39: o mesmo HTML, tokens e tipografia
- Irmão: [#39](https://github.com/edi2117/toda-saude/issues/39) — Administração interna; esta spec emenda o recorte da home

## Execution

- Repo: `edi2117/toda-saude` (working dir `toda-saude-municipal-ia/` no workspace)
- Base branch: `main`. Não existe `dev`. Commit medido: `origin/main` `cbdc573`.
- Feature branch: `feat/1-site-publico`, saindo de `origin/main`
- Motivo da base: N/A — a PR nasce na `main`

## Pontos

Os seis pontos do card cabem neste card só. Não nascem sub-issues. O rótulo `épico` sai. Nav completa na entrega: nenhuma rota da casca 404.

- [ ] Home com o nome Gestão de Saúde
- [ ] Descrição do projeto para empresa, município, condomínio ou bairro
- [ ] Página de login
- [ ] Cadastro em que a pessoa escolhe o tipo de grupo
- [ ] Quem somos
- [ ] Contato

## Requisitos & critérios de aceite

1. Dado o app da gestão no ar em `http://localhost:3013`, quando uma pessoa sem conta abre `/`, então a página mostra o nome **Gestão de Saúde** (marca do header e kicker), o subtítulo **Empresa, município, condomínio ou bairro**, o H1 **A saúde do seu grupo, no mesmo dia em que a equipe age.** e o lead que cita empresa, município, condomínio e bairro. Os quatro cards **Sua empresa**, **Seu município**, **Seu condomínio** e **Seu bairro** estão visíveis. Não mostra o H1 **Gestão** nem a frase **Painel, mapa e campanha.** Não dispara o login do serviço de autenticação. Não chama `/cadastros/profissionais`.
2. Dado essa home, quando a pessoa segue cada destino da nav, então `/quem-somos`, `/contato`, `/entrar` e `/cadastrar` abrem cada um no próprio endereço (não hash), com a mesma casca. A nav marca a rota atual. Nenhum desses links 404. `/cadastros/profissionais` continua existindo e **não** ganha essa nav.
3. Dado `/cadastrar`, quando a pessoa vê a página, então há um `<select>` **Para quem é** com a opção vazia **Escolha** e as opções **Empresa**, **Município**, **Condomínio** e **Bairro**, e os campos **Nome da empresa, do município, do condomínio ou do bairro**, **Nome de quem responde**, **Cargo** e **E-mail**. Não há `<form>` nem `<input type="password">`. O botão **Pedir acesso** é `type="button"`. O cadastro de profissionais em `/cadastros/profissionais` e `/cadastros/profissionais/novo` não muda de rota nem de regra.
4. Dado `/entrar`, quando a pessoa abre a página, então vê o kicker **Acesso da Gestão**, o H1 **Entrar**, os campos **Login** e **Senha**, o link **Esqueci a senha** e o link **Cadastre o seu grupo** → `/cadastrar`. Login e senha que conferem, com papel gestão, guardam a sessão e abrem `/administracao`. Login ou senha que não conferem deixam a pessoa em `/entrar` e mostram **Login ou senha não conferem.** Emenda de 14 dez 2026, aprovada por edi2117: revoga o aviso sem campos de 13 dez 2026.
5. Dado `/cadastrar` ou `/contato`, quando a pessoa aciona **Pedir acesso** ou **Enviar** — com campos vazios ou preenchidos —, então a página permanece no próprio endereço, mostra **O pedido não entra neste site. O acesso não abre agora.** (cadastro) ou **Nada foi enviado. Este site ainda não guarda mensagem.** (contato), **não** há `fetch` nem Server Action para a API, **não** nasce linha no banco, **não** cria conta no serviço de autenticação e **não** envia e-mail. Os botões são `type="button"` e não existe `<form>`.

## Premissas medidas

- `git branch -a` em 13 dez 2026 no working dir `toda-saude-municipal-ia` não tem `dev`. `origin/main` é `cbdc5734eb25af01007fcca6170130deead23127`.
- `git show origin/main:apps/gestao/app/page.tsx` linhas 6–8: H1 `Gestão`, parágrafo `Painel, mapa e campanha. Nenhuma rota recebe identificador de cidadão.`, componente `<Status />`.
- `git show origin/main:apps/gestao/app/layout.tsx` linha 2: `title: "Toda Saúde — Gestão"`. Linhas 8–10: `body` com fonte `sans-serif` e um `div` `margin: 24, maxWidth: 640` em volta de todas as páginas, inclusive cadastros.
- `git show origin/main:apps/gestao/package.json`: script só `dev` em `next dev -H 0.0.0.0 -p 3013`. Não há script de test no pacote. Dependências: `next`, `react`, `react-dom`, `@todasaude/api-client`.
- `git ls-tree -r --name-only origin/main -- apps/gestao`: não há `middleware.ts`, não há `globals.css`, não há `app/quem-somos`, `contato`, `entrar`, `cadastrar` nem `administracao`. Há só `app/page.tsx`, `layout.tsx`, `status.tsx` e `app/cadastros/profissionais/*`.
- `git show origin/main:apps/gestao/app/cadastros/profissionais/sessao.ts`: o token fica em `sessionStorage` na chave `todasaude.gestao.token`; o arquivo só guarda, lê e esquece o token, e `entrar()` redireciona para `/entrar` sem token. Não há redirect externo.
- `git show origin/main:services/api/src/main.ts` linhas 16–19: CORS já inclui `http://localhost:3013`. Esta spec não muda a API.
- `git show origin/main:packages/ui/src/index.ts` linhas 1–5: `cores.marinho = "#0f172a"`, `cores.teal = "#0f766e"`. São as mesmas do protótipo (`--navy`, `--teal`).
- `git ls-tree -r --name-only origin/main -- e2e` vazio. Não há suíte Cucumber/Playwright neste repo. O teste desta spec é `node --test` no pacote da gestão.
- `git grep` em `origin/main` por smtp/nodemailer/sendgrid em `*.ts` e `*.json`: nenhum arquivo. Não há envio de e-mail.
- Nesta sessão (13 dez 2026, 14h, máquina sem o binário `docker`): `docker` não está instalado, então não há prova de container parado ou no ar. Premissas de rota e copy são o `git show origin/main` acima, não o browser. Reconferido nesta sessão: `origin/main` continua `cbdc5734eb25af01007fcca6170130deead23127`; `page.tsx` linhas 6–7, `layout.tsx` linhas 2 e 8–10, árvore de `apps/gestao`, `sessao.ts` linhas 1 e 35, CORS nas linhas 16–19 de `services/api/src/main.ts` e `cores` em `packages/ui/src/index.ts` linhas 1–5 batem com o que esta seção afirma.
- O protótipo `documentos/prototipo/site-publico.html` (lido em 13 dez 2026) tem as views `home`, `login`, `cadastro`, `quem-somos` por hash. Não tem view `contato`. A nav é Home, Quem somos, Entrar, Cadastrar. O cadastro do protótipo tem campo senha (linhas 228–229). O login do protótipo tem e-mail e senha (linhas 194–201) e `method="get"` no hash — sem `preventDefault` a senha iria para a query string.
- O card #39, na spec publicada, manda a home operacional continuar em `apps/gestao/app/page.tsx` e a casca no root `layout.tsx` (`planning/39-crud-profissional/spec.md` linhas 127 e 160–161). As linhas 120–124 dessa spec são Zod e rota da API, não a home. Essa mudança **não** está em `origin/main`. Nesta sessão, a branch de trabalho `feat/39-crud-profissional` (não é a base deste card) já tem o shell: `apps/gestao/app/layout.tsx` linhas 1–16 importam `ShellAdministracao` e envolvem `{children}`; `apps/gestao/app/page.tsx` linhas 1–16 renderizam `tituloHome`; `shell-administracao.tsx` linha 81 é `pathname === "/"` e a linha 91 é `href="/"`; `globals.css` linhas 16–20 põem `height: 100%` em `html, body`. A branch deste card nasce de `origin/main`, onde isso não existe.

## Technical Overview

O site público é o próprio `apps/gestao`, na porta 3013 que já existe. `/` deixa de ser o stub operacional e vira a home da **Gestão de Saúde**. Quem ainda não é cliente lê o projeto e segue para quem somos, contato, entrar e cadastrar. Quem já opera a equipe continua em `/cadastros/profissionais`, com o login do serviço de autenticação que já está lá.

Não nasce app, porta, tabela, rota de API nem usuário. Os seis pontos saem juntos neste card, numa branch, para a nav não apontar para 404. Pedido persistido, tenant, senha de futuro cliente e sessão pública ficam fora.

Um grupo de rota: `(publico)`. A casca e o CSS de página grande ficam sob `.publico`. Cadastros continuam em `app/cadastros/` e não herdam H1 de 40px nem o header marinho. Não há grupo `(gestao)`.

## Implementation Details

### Contrato com o #39

A branch deste card sai de `origin/main` (`cbdc573`), onde `/` ainda é o stub. Não edita a branch `feat/39-crud-profissional` nem a spec publicada do #39.

**Neste PR, contra `origin/main`.** `ShellAdministracao` não existe. O implementador não escolhe shell.

| Arquivo | O que este PR faz |
| --- | --- |
| `app/(publico)/page.tsx` | Home pública. URL `/`. |
| `app/page.tsx` | Removido. |
| `app/administracao/page.tsx` | Stub da `main`: H1 `Gestão`, a frase do painel, `<Status />`. URL `/administracao`. |
| `app/layout.tsx` | `html`, `body`, fonte, `globals.css`. Sem shell e sem o `div` de 640px. |
| `app/cadastros/layout.tsx` | Só `margin: 24`, `maxWidth: 640` e `title` `Toda Saúde — Gestão`. |
| `app/cadastros/profissionais/**` | Não mexe. |

Este PR não cria `administracao/layout.tsx` e não cria `shell-administracao.tsx`.

**Depois que as duas branches se encontram**, nas duas ordens, o resultado é só este conjunto. Quem rebasinga aplica a lista. Não escolhe outro dono.

- `app/(publico)/page.tsx` continua sendo `/`. `app/page.tsx` não existe.
- `app/layout.tsx` não renderiza `ShellAdministracao` e não tem o `div` de 640px.
- `app/cadastros/layout.tsx` e `app/administracao/layout.tsx` renderizam `ShellAdministracao`, sem o recuo de 640px. O `title` deixa de ser `Toda Saúde — Gestão` e passa a ser o `tituloDocumento` do #39, `Toda Saúde — Administração`.
- `app/administracao/page.tsx` deixa o H1 `Gestão`. O H1 é `Administração` e a frase do painel permanece. URL `/administracao`.
- Em `shell-administracao.tsx`, o Home deixa de ser `href="/"` com `pathname === "/"` (na branch do #39, linhas 81 e 91) e passa a `href="/administracao"` com ativo `pathname === "/administracao"`.
- `height: 100%` em `html, body` (na branch do #39, `globals.css` linhas 16–20) sai. A altura da casca interna fica em `.app-shell`.
- `sessao.ts` não muda de pasta nem de lógica.

Tokens CSS (`:root`) podem ser compartilhados num `globals.css` só. `body` neste card: só reset e fonte — proibido `display`, `overflow` e `height` no `body`. Toda regra de página pública é prefixada `.publico`. O menu do #39, quando existir, fica sob `.app-shell` e não estiliza `.publico`.

### Grupos de rota

- `apps/gestao/app/layout.tsx` — `html`, `body`, `lang="pt-BR"`, Inter (`next/font/google`, pesos 400, 600, 700), import de `globals.css`. **Sem** `div` `maxWidth: 640`. Sem título default de Gestão de Saúde aqui: cada grupo define o seu.
- `apps/gestao/app/globals.css` — `:root` com os tokens do protótipo (`--navy #0f172a`, `--teal #0f766e`, `--bg #f8fafc`, `--line #e2e8f0`, `--muted #334155`, `--wash #f0fdfa`, `--focus #0369a1`, `--card #ffffff`). `body` só margin 0, fonte e cor — **proibido** `display`/`overflow`/`height` no `body`. Toda regra de página pública prefixada `.publico` (`.publico h1`, `.publico .top`, `.publico .brand`, `.publico .nav`, `.publico .panel`, `.publico .btn`, `.publico label`, `.publico footer`, `.publico input`, `.publico select`, `.publico textarea`, `.publico button`). Se o #39 já tiver `:root` no rebase, reutilizar e não duplicar.
- `apps/gestao/app/(publico)/layout.tsx` — metadata `title: "Gestão de Saúde"`. Envolve `children` em `<div className="publico">` + casca. Só as rotas deste grupo.
- `apps/gestao/app/(publico)/page.tsx` — home. URL `/`.
- `apps/gestao/app/(publico)/quem-somos/page.tsx`
- `apps/gestao/app/(publico)/contato/page.tsx` — Server Component. Exporta `metadata.title = "Gestão de Saúde — contato"` e renderiza o client `formulario.tsx`.
- `apps/gestao/app/(publico)/contato/formulario.tsx` — Client Component do clique.
- `apps/gestao/app/(publico)/entrar/page.tsx` — Server Component. Sem form.
- `apps/gestao/app/(publico)/cadastrar/page.tsx` — Server Component. Exporta `metadata.title = "Gestão de Saúde — cadastro"` e renderiza o client `formulario.tsx`.
- `apps/gestao/app/(publico)/cadastrar/formulario.tsx` — Client Component do clique.
- `apps/gestao/app/(publico)/casca.tsx` — Client Component
- `apps/gestao/app/(publico)/textos.ts`
- `apps/gestao/app/administracao/page.tsx` — neste PR, o stub da `main`: H1 `Gestão`, a frase do painel, `<Status />` importado de `../status`. URL `/administracao`. Sem casca pública. No encontro com o #39 o H1 passa a `Administração`, como a lista “depois que as duas branches se encontram”.
- `apps/gestao/app/cadastros/layout.tsx` — metadata `title: "Toda Saúde — Gestão"` e o wrapper `margin: 24` / `maxWidth: 640`. Sem `.publico`. Não altera os arquivos de `profissionais/`.

### Casca

`apps/gestao/app/(publico)/casca.tsx` é **Client Component** (`usePathname`). Header e footer do protótipo. Marca: forte `Gestão de Saúde`, span `Empresa, município, condomínio ou bairro`, link para `/`. Nav, `aria-label="Site público"`: Home `/`, Quem somos `/quem-somos`, Contato `/contato`, Entrar `/entrar`, Cadastrar `/cadastrar` (classe CTA teal). Item ativo: `pathname === href`. Rodapé: `Gestão de Saúde` à esquerda e `Para a empresa, o município, o condomínio ou o bairro` à direita.

`apps/gestao/app/(publico)/textos.ts` exporta `home`, `quemSomos`, `nav`, `entrar`, `cadastro` e `contato`, para o teste importar sem jsdom. Home, quem somos e entrar são Server Components filhos da casca.

Largura da área pública: `max-width: 1080px` no conteúdo, como `.wrap` do protótipo. Header e footer full-bleed, fundo do header `--navy`, texto branco.

### Home

Conteúdo literal da `<section id="home">` do protótipo: kicker, H1, lead, botões **Pedir acesso** → `/cadastrar` e **Ler o que o projeto faz** → `/quem-somos`, os quatro `place`, os três `card` (Mapa do grupo, Indicadores do dia, Campanha que chega) e a `band`. Ícones SVG iguais aos do HTML.

Copy obrigatória, sem reescrever:

- Kicker: `Gestão de Saúde`
- H1: `A saúde do seu grupo, no mesmo dia em que a equipe age.`
- Lead: `Gestão de Saúde é para a sua empresa ou o seu município, o seu condomínio ou o seu bairro. Mostra onde agir, qual campanha publicar e quem precisa de cuidado.`
- Places, cards e band: parágrafos do HTML do protótipo.

### Quem somos

Copy literal da `<section id="quem-somos">` do protótipo. Botões **Pedir acesso** → `/cadastrar` e **Voltar à home** → `/`. Title do documento: `Gestão de Saúde — quem-somos`.

### Contato

O protótipo não tem esta tela. O card pede o endereço. Mesma casca, `max-width` do `.panel` (440px).

- Kicker: `Contato`
- H1: `Fale com a Gestão de Saúde`
- Lead: `Empresa, município, condomínio ou bairro. Esta mensagem não cria acesso e não é enviada.`
- Campos na página, sem atributo `required` (o botão não é submit): Nome (`autocomplete="name"`), E-mail (`type="email"`), Mensagem (`textarea`, `min-height: 120px`)
- Botão: `Enviar`, `type="button"`. Não há `<form>`.
- Clique, com campos vazios ou preenchidos: estado local, texto `Nada foi enviado. Este site ainda não guarda mensagem.` Sem `fetch`, sem Server Action. Não ecoar o que a pessoa digitou depois.
- O título do documento sai do Server Component, não do client.

Nav ganha **Contato** entre Quem somos e Entrar.

### Entrar

Emenda 14 dez 2026 (edi2117 aprovou nesta sessão). O texto de 13 dez 2026 — aviso, sem `<form>` e sem `<input>`, pm-2 — deixa de valer. O parecer daquele dia fica em `## Pareceres do painel` como registro, não como contrato.

A página mostra o panel do protótipo com campos de autenticação. Kicker **Acesso da Gestão**, H1 **Entrar**, lead **Use o login e a senha de quem administra a empresa, o município, o condomínio ou o bairro.** Campos **Login** (`type="text"`, `autocomplete="username"`) e **Senha** (`type="password"`). O `<form>` não tem `method`: o envio chama `POST {NEXT_PUBLIC_AUTENTICACAO_URL}/v1/sessoes` com `{login, senha}` e não coloca a senha na URL. Senha conferida e papel `gestao`: `guardarToken` (a mesma chave de `sessao.ts`, arquivo não editado) e navegação para `/administracao`. Senha que não confere, papel ausente ou falha de rede: permanece em `/entrar` e mostra **Login ou senha não conferem.** A senha não é gravada nem reexibida. Link **Esqueci a senha** leva à tela `/entrar/esqueci` do app. Hint **Ainda não tem acesso?** com **Cadastre o seu grupo** → `/cadastrar`. Title no Server Component: `Gestão de Saúde — login`. O clique fica no Client Component `entrar/formulario.tsx`.

### Cadastrar

Visual da `<section id="cadastro">`, panel `max-width: 520px`. Kicker `Futuro cliente`. H1 `Cadastrar o seu grupo`. Lead do protótipo, mais a frase **Este pedido não é enviado e não cria acesso.**

Campos, nesta ordem:

1. `Para quem é` — `<select name="tipo">` sem `required`: opção vazia `Escolha`, depois `Empresa`, `Município`, `Condomínio`, `Bairro`
2. `Nome da empresa, do município, do condomínio ou do bairro` — text, `autocomplete="organization"`
3. `Nome de quem responde` — text, `autocomplete="name"`
4. `Cargo` — text, `autocomplete="organization-title"`
5. `E-mail` — email, `autocomplete="email"`

**Não** renderizar o input senha do protótipo (`site-publico.html` linhas 228–229). Nenhum campo leva `required`. Não há `<form>`. Botão `Pedir acesso`, `type="button"`. Hint: o protótipo diz `Já tem conta?` (linha 231); esta página diz `Quer ler o projeto?` com link `Quem somos` → `/quem-somos`, porque conta ainda não existe. Clique, com campos vazios ou preenchidos: mostra `O pedido não entra neste site. O acesso não abre agora.` Sem `fetch`, sem Server Action. Não ecoar os campos depois. O título do documento sai do Server Component.

### O que não muda

- `apps/gestao/app/cadastros/profissionais/sessao.ts` — não muda de pasta nem de lógica (guardar, ler e esquecer o token; `entrar()` para `/entrar`).
- API, CORS, `packages/api-client`, `services/api/db/*`. O link **Esqueci a senha** leva à tela `/entrar/esqueci` do app; o serviço de autenticação não tem SMTP.
- Apps `paciente` e `atendimento`.
- Nome da pasta `apps/gestao` e o papel `gestao`.

### Layout aprovado

Contrato visual: `documentos/prototipo/site-publico.html` e os prints da home, cadastro e quem somos. Tipografia Inter 16px, rótulo 14px/700, controle 44px, botão primário teal, botão ghost branco com borda `--line`. Header marinho. Não copiar o JS de hash do protótipo. O print de login é contrato dos campos de credencial, pela emenda de 14 dez 2026. O rótulo do primeiro campo é **Login**, para aceitar o usuário da semente além do e-mail.

## File Change Summary

- `apps/gestao/app/layout.tsx` — root mínimo + Inter + `globals.css`; sai o wrapper 640px e o título único
- `apps/gestao/app/globals.css` — criado; regras de página só em `.publico`
- `apps/gestao/app/(publico)/layout.tsx` — criado
- `apps/gestao/app/(publico)/page.tsx` — home pública (substitui `app/page.tsx`)
- `apps/gestao/app/(publico)/quem-somos/page.tsx` — criado
- `apps/gestao/app/(publico)/contato/page.tsx` — Server Component, título
- `apps/gestao/app/(publico)/contato/formulario.tsx` — Client Component
- `apps/gestao/app/(publico)/entrar/page.tsx` — Server Component, título
- `apps/gestao/app/(publico)/entrar/formulario.tsx` — Client Component, login e senha (emenda 14 dez 2026)
- `apps/gestao/app/cadastros/profissionais/credencial.ts` — troca a senha pelo token; não edita `sessao.ts`
- `apps/gestao/app/(publico)/cadastrar/page.tsx` — Server Component, título
- `apps/gestao/app/(publico)/cadastrar/formulario.tsx` — Client Component
- `apps/gestao/app/(publico)/casca.tsx` — criado, Client Component
- `apps/gestao/app/(publico)/textos.ts` — criado
- `apps/gestao/app/administracao/page.tsx` — stub + Status
- `apps/gestao/app/cadastros/layout.tsx` — wrapper 640px e título `Toda Saúde — Gestão`
- `apps/gestao/app/page.tsx` — removido
- `apps/gestao/test/site-publico.test.ts` — criado

Nenhum arquivo da API, nenhum SQL. Em `cadastros/profissionais/` a emenda de 14 dez 2026 só acrescenta `credencial.ts`. `sessao.ts` não muda.

## Migrations & compatibilidade

N/A — nenhuma tabela, coluna ou formato em disco. O site é página no app que já existe. Expand/contract não se aplica.

## Rollback

Reverter o merge da PR na `main`. As rotas novas somem; `/` volta ao stub. `/cadastros/profissionais` não depende destas páginas. Sem dado para limpar.

## Verificação pós-deploy

Este é o gate visível (o `node --test` não abre o browser). Abrir `https://<host-da-gestao>/` sem cookie. Conferir o nome Gestão de Saúde, o subtítulo com os quatro públicos e que a URL **não** redireciona para `/entrar`. Seguir nav: `/quem-somos`, `/contato`, `/entrar`, `/cadastrar` abrem (nenhum 404). A home mostra **Mapa do grupo** e **Ainda sem conta**. `/quem-somos` mostra **Organiza a promoção da saúde**. Em `/entrar` há **Login**, **Senha**, **Esqueci a senha** e **Cadastre o seu grupo**. Senha errada mostra **Login ou senha não conferem.** e a URL continua `/entrar`. Login `gestao` com a senha da semente abre `/administracao` com a sessão da gestão. Em `/cadastrar` o select tem os quatro tipos e não há senha. Preencher o e-mail, clicar **Pedir acesso** e **Enviar**: a URL não ganha query, a página não dispara requisição, e as frases honestas aparecem. O e-mail digitado não volta na tela. Abrir `/cadastros/profissionais` e confirmar que o login continua nesse endereço e que **não** há o header público. `/administracao` mostra o stub do painel, sem o header público. Não há query de banco.

## Plano de testes

Comando: `node --experimental-strip-types --test apps/gestao/test/site-publico.test.ts`

O teste importa `apps/gestao/app/(publico)/textos.ts` e lê como texto os arquivos em `apps/gestao/app/(publico)/`. Não sobe o Next. Não fala com a API. Fora de `entrar/formulario.tsx`, falha se algum arquivo dessa pasta contiver `type="password"`, `<form`, `method=`, `fetch(`, `sendBeacon`, `location.href`, `sessionStorage` ou `"use server"`. O formulário de entrar é a exceção da emenda de 14 dez 2026: tem senha e `<form`, sem `method=`, sem `fetch(` e sem `sessionStorage` no próprio arquivo (o token sai de `credencial.ts`).

| Critério | Caso no arquivo |
| --- | --- |
| 1 | `home fala Gestão de Saúde e os quatro públicos` — `textos.home` contém o nome, o H1, o lead, os quatro títulos, `Mapa do grupo` e `Ainda sem conta`; `textos.quemSomos` contém `Organiza a promoção da saúde`; nenhum dos dois contém `Painel, mapa e campanha` |
| 2 | `nav aponta para os quatro endereços` — `textos.nav` é `[ { rotulo: "Home", href: "/" }, { rotulo: "Quem somos", href: "/quem-somos" }, { rotulo: "Contato", href: "/contato" }, { rotulo: "Entrar", href: "/entrar" }, { rotulo: "Cadastrar", href: "/cadastrar" }]` |
| 3 | `cadastro pede o tipo do grupo e não pede senha` — `textos.cadastro.tipos` é `["Empresa", "Município", "Condomínio", "Bairro"]`; `textos.cadastro.temSenha === false`; campos = tipo, nome do grupo, responsável, cargo, e-mail |
| 4 | `entrar pede login e senha` — `textos.entrar.temSenha === true`; rótulos **Login** e **Senha**; erro **Login ou senha não conferem.**; link **Esqueci a senha**; destino `/administracao`; o formulário tem `type="password"` e `<form` sem `method=` |
| 5 | `cadastro e contato não afirmam envio` — `textos.cadastro.aposEnvio` e `textos.contato.aposEnvio` iguais às frases do critério 5 |

O teste de copy não substitui a verificação pós-deploy. Não há e2e neste repo (premissa). Não criar pasta `e2e/`.

## Technical Decisions

- **Profundidade Completa.** Várias rotas e a porta de entrada da gestão. Descartado Lite e Rota curta.
- **Um card, sem filhos.** Os seis pontos cabem em até 8 tasks e a nav precisa nascer completa. Duas fases (home agora, o resto depois) deixavam 404 e não fechavam o critério 2. Descartado um ponto = uma fase.
- **O site público é `apps/gestao`, `/` é a home pública.** Reusa porta 3013, CORS e o app. Descartado `apps/publico`. Descartado `/site` como home.
- **Só o grupo `(publico)`.** A casca pública não pode ser o root, senão o cadastro de profissionais herda o header. Descartado o grupo `(gestao)` e o move de `cadastros/`: a branch do #39 já edita `app/cadastros/profissionais/` e o root layout; mover a pasta duplica a árvore do login. O recuo de 640px desce para `app/cadastros/layout.tsx`.
- **`/administracao` herda o stub; o Home do #39 aponta para essa rota no merge.** A spec publicada do #39 não é reescrita aqui: a task 1 dessa branch já está no código. A tabela em `### Contrato com o #39` é o que vale quando as branches se encontram.
- **Sem senha no cadastro e sem envio em contato.** Persistência de pedido e e-mail de contato ficam para um card futuro (não há SMTP). Copy de submit do cadastro e do contato **não** diz “recebemos”.
- **Entrar autentica no mesmo origin (emenda 14 dez 2026).** A decisão de 13 dez 2026 recusava senha no origin do token. edi2117 revogou isso: `/entrar` pede login e senha, troca pelo token opaco do serviço de autenticação e guarda com `guardarToken`. Descartado manter o aviso sem campos. A senha não fica em disco nem na URL. Cadastro continua sem senha.
- **Contato entra na nav.** O protótipo omitiu; o card lista o ponto.
- **Copy literal do protótipo** na home e em quem somos. O `<form method="get">` do cadastro (linha 208) **não** é copiado: Cadastrar é o `formulario.tsx` sem `<form>`, sem senha e sem `method=`. O login do protótipo (linha 194) volta a ter campos, sem `method="get"`, pela emenda de 14 dez 2026.
- **Inter via `next/font/google`, pesos 400, 600 e 700, no build.** O protótipo puxa `fonts.googleapis.com` no browser (pesos 560, 650, 750). Descartado o `<link>` em runtime: o visitante não fala com o Google. O fallback da pilha continua `Inter, "Segoe UI", system-ui, sans-serif`.
- **Teste de copy + verificação humana no pós-deploy.** Não há e2e no repo. Inventar Playwright aqui é a primeira suíte do produto, fora deste card.

## Coding Standards

TypeScript no estilo de `apps/gestao/app/page.tsx` da `main`. Copy em `textos.ts`. Client Component: a casca (`usePathname`) e os dois `formulario.tsx`. Home, quem somos, entrar e as `page.tsx` de contato e cadastro são Server Components — `metadata` não sai de client. Não adicionar dependência npm. Não criar `apps/publico`. Não editar `sessao.ts`. Não gravar a senha nem o pedido de cadastro. O token de quem entrou por `/entrar` usa `guardarToken`. Não usar hash (`#login`). Não ecoar input de PII depois do clique. Regras globais de página só sob `.publico`. Simplicidade: o HTML do protótipo vira JSX, não um design system novo. Rótulo público 14px, como `site-publico.html` linha 85. O rótulo 16px do #39 fica no shell da administração, fora de `.publico`.

## Pareceres do painel

Painel: `cursor-task` (substituto; Claude CLI indisponível). Spec sensível fail-closed (Jev indisponível). Rodada abaixo é a que devolveu parecer nesta sessão, sobre o texto anterior ao contrato de merge.

| Papel | Executor | Veredito | Achados |
| --- | --- | --- | --- |
| produto | cursor-task | Aprovar com ajustes | [pm-1] alta — emenda da home não estava na spec do #39. Aplicado na tabela `### Contrato com o #39`: esta branch não reescreve a spec do #39 (task 1 já no código); o merge tem dono por arquivo. [pm-2] alta — `/entrar` não é o print com senha. Aplicado: o print deixa de ser contrato de credencial; o critério 4 é o aviso, sem form. [pm-3] media — campos obrigatórios que não vão a lugar nenhum. Aplicado: sem `required` e sem `<form>`; o clique mostra a frase mesmo vazio. [pm-4] media — pós-deploy não clicava. Aplicado. [pm-5] baixa — hint do cadastro. Não aplicado: “Já tem conta?” é falso; a página diz “Quer ler o projeto?”. [pm-6] baixa — rótulo 14px vs 16px do #39. Não aplicado como bug: 14px é a linha 85 do protótipo, sob `.publico`; 16px fica no shell do #39. |
| arquiteto | cursor-task | Refazer | [arq-1] alta — dois donos de `/`. Aplicado com a tabela de merge e com a base `origin/main`, sem grupo `(gestao)`. [arq-2] alta — a spec movia e não movia `cadastros/`. Aplicado: `cadastros/` fica no path atual; o 640px desce para `app/cadastros/layout.tsx`. [arq-3] media — teste não lia o JSX. Aplicado: o teste lê o fonte dos três arquivos e falha em senha, form, fetch e server action. [arq-4] media — `next/font/google` no root. Não aplicado como corte: é a mesma escolha do #39 e o visitante não chama o Google; falha de rede no build para a implementação, não vira `<link>` runtime. [arq-5] media — metadata em Client Component. Aplicado: título só no Server Component; o clique fica em `formulario.tsx`. |
| seguranca | cursor-task | Aprovar com ajustes | [seg-1] media — teste não prendia envio. Aplicado junto com [arq-3]. [seg-2] media — CSP no origin do token. Não aplicado: `script-src 'self'` sem nonce quebra o bootstrap do Next 15; esta spec não ecoa input nem adiciona script de terceiro. CSP com nonce é outro card. [seg-3] baixa — fonte no build. Já era a decisão; mantido. [seg-4] baixa — URL de retorno fixa em localhost. Superado: não há mais redirect externo; `sessao.ts` não muda neste card. |

Divergência de 13 dez 2026: produto queria o print de login como contrato; segurança e a spec recusavam senha no mesmo origin do token. Ficou o aviso, sem campo. Não houve média. Emenda de 14 dez 2026: edi2117 revogou essa recusa. O contrato vigente de `/entrar` é o critério 4 reescrito acima.

| Papel | Executor | Veredito | Achados |
| --- | --- | --- | --- |
| produto | cursor-task R2 | Aprovar | [pm-1] baixa — o gate não lia “Mapa do grupo”, “Ainda sem conta” nem “Organiza a promoção da saúde”. Aplicado no teste e no pós-deploy. |
| arquiteto | cursor-task R2 | Aprovar com ajustes | [arq-1] alta — o shell mudava de dono conforme a ordem do rebase. Aplicado: as duas ordens terminam no mesmo conjunto (root sem shell; shell só em `cadastros/layout.tsx` e `administracao/layout.tsx`; Home em `/administracao`). O PR contra `origin/main` não cria esses layouts de shell. [arq-2] baixa — `height: 100%` no CSS do #39. Aplicado na regra de merge. |
| seguranca | cursor-task R2 | Aprovar com ajustes | [seg-1] media — a copy literal ainda incluía os forms. Aplicado: a decisão tira os dois `<form method="get">`; a varredura cobre `app/(publico)/` inteiro; o pós-deploy preenche o e-mail e confere URL sem query. [seg-2] baixa — `sessionStorage` no mesmo origin. Aplicado na mesma varredura. |
| produto | cursor-task R3 | Refazer | [pm-1] alta — a tabela “depois do encontro” ainda descrevia o H1 `Gestão` e o 640px do PR. Aplicado: duas listas. Neste PR o stub diz Gestão. No encontro o H1 é Administração e o title é `Toda Saúde — Administração`. |
| arquiteto | cursor-task R3 | Refazer | [arq-1] alta — a mesma tabela contradizia a lista do shell. Aplicado na separação das duas listas. Quem implementa contra `origin/main` não escolhe shell: o arquivo não existe. Quem rebasinga aplica a segunda lista. |
| seguranca | cursor-task R3 | Aprovar | Nenhum bloqueante. |
