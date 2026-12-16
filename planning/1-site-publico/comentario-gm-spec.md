<!-- gm:spec -->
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
3. Dado `/cadastrar`, quando a pessoa vê o formulário, então o campo **Para quem é** é um `<select>` obrigatório com as opções vazia **Escolha**, **Empresa**, **Município**, **Condomínio** e **Bairro**. Há campos obrigatórios **Nome da empresa, do município, do condomínio ou do bairro**, **Nome de quem responde**, **Cargo** e **E-mail**. Não há `<input type="password">`. O botão é **Pedir acesso**. O cadastro de profissionais em `/cadastros/profissionais` e `/cadastros/profissionais/novo` não muda de rota nem de regra.
4. Dado `/entrar`, quando a pessoa abre a página, então vê o kicker **Acesso da Gestão**, o H1 **Entrar** e o texto **O acesso da gestão para empresa, município, condomínio ou bairro ainda não está ligado neste site.** Não há `<form>` nem `<input>`. Não chama o serviço de autenticação, não grava token e não abre `/cadastros/profissionais`. Há o link **Peça acesso para o seu grupo** → `/cadastrar`.
5. Dado `/cadastrar` ou `/contato` com os obrigatórios preenchidos, quando a pessoa envia, então a página permanece no próprio endereço, mostra **O pedido não entra neste site. O acesso não abre agora.** (cadastro) ou **Nada foi enviado. Este site ainda não guarda mensagem.** (contato), **não** há `fetch` nem Server Action para a API, **não** nasce linha no banco, **não** cria conta no serviço de autenticação e **não** envia e-mail. Os botões são `type="button"` (não há submit nativo de `<form method="get">`).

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
- O card #39 (`planning/39-crud-profissional/spec.md` § Administração, linhas 120–124) manda `apps/gestao/app/page.tsx` passar a se chamar Administração. Essa spec ainda não está em `origin/main`. Esta spec toma `/` para o site público; Administração fica em `/administracao`.

## Technical Overview

O site público é o próprio `apps/gestao`, na porta 3013 que já existe. `/` deixa de ser o stub operacional e vira a home da **Gestão de Saúde**. Quem ainda não é cliente lê o projeto e segue para quem somos, contato, entrar e cadastrar. Quem já opera a equipe continua em `/cadastros/profissionais`, com o login do serviço de autenticação que já está lá.

Não nasce app, porta, tabela, rota de API nem usuário. Os seis pontos saem juntos neste card, numa branch, para a nav não apontar para 404. Pedido persistido, tenant, senha de futuro cliente e sessão pública ficam fora.

Dois grupos de rota Next: `(publico)` e `(gestao)`. A casca e o CSS de página grande ficam sob `.publico`. Cadastros não herdam H1 de 40px nem o header marinho.

## Implementation Details

### Contrato com o #39

Esta spec emenda o recorte da home do #39. Sem isso as duas branches reescrevem `app/page.tsx` e `app/layout.tsx`.

- `/` é a home pública. Nunca é Administração.
- A home interna (título Administração, frase do painel, menu do `layout.html` do #39) é `/administracao`.
- O item Home do menu do #39 aponta para `/administracao`, não para `/`.
- O #39 não grava `tituloHome` em `app/page.tsx` nem em `app/(publico)/page.tsx`. Grava em `app/(gestao)/administracao/page.tsx`. O título do documento interno fica em `app/(gestao)/layout.tsx`, não no root.
- O #39 **não** monta o `app-shell` em `app/layout.tsx`. O shell vive em `app/(gestao)/layout.tsx`, que envolve `/administracao` e `/cadastros/*`.
- Esta spec move `app/cadastros/` para `app/(gestao)/cadastros/` (URLs `/cadastros/profissionais` iguais; `sessao.ts` linha 35 não muda). O recuo 640px fica só em `app/(gestao)/cadastros/layout.tsx` até o #39 trocar pelo shell. `/administracao` não usa esse wrapper.
- Tokens CSS (`:root`) podem ser compartilhados num `globals.css` só. `body` neste card e no #39: só reset e fonte — **proibido** `body { display, overflow, height }`. Flex/overflow do menu interno ficam em `.app-shell`. Toda regra de página pública (`.top`, `.brand`, `.nav`, `.panel`, `.btn`, `h1`, `label`, `footer`, input) é prefixada `.publico …`. O #39 copia `layout.html` sob `.app-shell` (`.app-shell .lado`, `.app-shell .brand`, `.app-shell .panel`).

### Grupos de rota

- `apps/gestao/app/layout.tsx` — `html`, `body`, `lang="pt-BR"`, Inter (`next/font/google`, pesos 400, 600, 700), import de `globals.css`. **Sem** `div` `maxWidth: 640`. Sem título default de Gestão de Saúde aqui: cada grupo define o seu.
- `apps/gestao/app/globals.css` — `:root` com os tokens do protótipo (`--navy #0f172a`, `--teal #0f766e`, `--bg #f8fafc`, `--line #e2e8f0`, `--muted #334155`, `--wash #f0fdfa`, `--focus #0369a1`, `--card #ffffff`). `body` só margin 0, fonte e cor — **proibido** `display`/`overflow`/`height` no `body`. Toda regra de página pública prefixada `.publico` (`.publico h1`, `.publico .top`, `.publico .brand`, `.publico .nav`, `.publico .panel`, `.publico .btn`, `.publico label`, `.publico footer`, `.publico input`, `.publico select`, `.publico textarea`, `.publico button`). Se o #39 já tiver `:root` no rebase, reutilizar e não duplicar.
- `apps/gestao/app/(publico)/layout.tsx` — metadata `title: "Gestão de Saúde"`. Envolve `children` em `<div className="publico">` + casca. Só as rotas deste grupo.
- `apps/gestao/app/(publico)/page.tsx` — home. URL `/`.
- `apps/gestao/app/(publico)/quem-somos/page.tsx`
- `apps/gestao/app/(publico)/contato/page.tsx`
- `apps/gestao/app/(publico)/entrar/page.tsx`
- `apps/gestao/app/(publico)/cadastrar/page.tsx`
- `apps/gestao/app/(publico)/casca.tsx` — Client Component
- `apps/gestao/app/(publico)/textos.ts`
- `apps/gestao/app/(gestao)/layout.tsx` — metadata `title: "Toda Saúde — Gestão"` (ou Administração se o #39 já mergeou). Sem casca pública. Sem `.publico`. Único pai de `/administracao` e `/cadastros/*`.
- `apps/gestao/app/(gestao)/administracao/page.tsx` — stub atual: H1 `Gestão`, frase do painel, `<Status />` importado de `../../status`. URL `/administracao`.
- `apps/gestao/app/(gestao)/cadastros/layout.tsx` — wrapper 640px da `main`, só nesta subárvore, até o #39. Sem casca pública.
- `apps/gestao/app/(gestao)/cadastros/profissionais/*` — move dos arquivos que hoje estão em `app/cadastros/profissionais/`. URLs iguais. Não altera a lógica de `sessao.ts`.

### Casca

`apps/gestao/app/(publico)/casca.tsx` é **Client Component** (`usePathname`). Header e footer do protótipo. Marca: forte `Gestão de Saúde`, span `Empresa, município, condomínio ou bairro`, link para `/`. Nav, `aria-label="Site público"`: Home `/`, Quem somos `/quem-somos`, Contato `/contato`, Entrar `/entrar`, Cadastrar `/cadastrar` (classe CTA teal). Item ativo: `pathname === href`. Rodapé: `Gestão de Saúde` à esquerda e `Para a empresa, o município, o condomínio ou o bairro` à direita.

`apps/gestao/app/(publico)/textos.ts` — toda a copy, exportada, para o teste importar sem jsdom. Home, quem somos e entrar são Server Components filhos da casca.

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
- Campos obrigatórios: Nome (`autocomplete="name"`), E-mail (`type="email"`), Mensagem (`textarea`, `min-height: 120px`)
- Botão: `Enviar`, `type="button"` (não é submit de `<form>`)
- Clique: estado local, texto `Nada foi enviado. Este site ainda não guarda mensagem.` Sem `<form method="get">`, sem `fetch`, sem Server Action. Não ecoar o que a pessoa digitou depois.
- Title: `Gestão de Saúde — contato`

Nav ganha **Contato** entre Quem somos e Entrar.

### Entrar

Visual do panel do protótipo (kicker e H1), **sem `<form>` e sem `<input>`**. O lead do protótipo (“Use o e-mail…”) não entra: não há campo para usar. Texto no panel: `O acesso da gestão para empresa, município, condomínio ou bairro ainda não está ligado neste site.` Hint: `Quer conhecer o projeto?` com link `Peça acesso para o seu grupo` → `/cadastrar`. Não importa `sessao.ts`. Não redireciona. Title: `Gestão de Saúde — login`.

### Cadastrar

Visual da `<section id="cadastro">`, panel `max-width: 520px`. Kicker `Futuro cliente`. H1 `Cadastrar o seu grupo`. Lead do protótipo, mais a frase **Este pedido não é enviado e não cria acesso.**

Campos, nesta ordem:

1. `Para quem é` — `<select name="tipo" required>`: opção vazia `Escolha`, depois `Empresa`, `Município`, `Condomínio`, `Bairro`
2. `Nome da empresa, do município, do condomínio ou do bairro` — text, `autocomplete="organization"`
3. `Nome de quem responde` — text, `autocomplete="name"`
4. `Cargo` — text, `autocomplete="organization-title"`
5. `E-mail` — email, `autocomplete="email"`

**Não** renderizar o input senha do protótipo (`site-publico.html` linhas 228–229). Botão `Pedir acesso`, `type="button"` (não é submit de `<form>`). Hint `Quer ler o projeto?` com link `Quem somos` → `/quem-somos`. Clique: mostra `O pedido não entra neste site. O acesso não abre agora.` Sem `<form method="get">`, sem `fetch`, sem Server Action. Não ecoar os campos depois. Title: `Gestão de Saúde — cadastro`.

### O que não muda

- A lógica de `sessao.ts` (guardar, ler e esquecer o token; `entrar()` para `/entrar`). O arquivo só muda de pasta, para `app/(gestao)/cadastros/profissionais/sessao.ts`.
- API, serviço de autenticação, CORS, `packages/api-client`, `services/api/db/*`.
- Apps `paciente` e `atendimento`.
- Nome da pasta `apps/gestao` e o papel `gestao`.

### Layout aprovado

Contrato visual: `documentos/prototipo/site-publico.html` e os prints da home, cadastro e quem somos. Tipografia Inter 16px, rótulo 14px/700, controle 44px, botão primário teal, botão ghost branco com borda `--line`. Header marinho. Não copiar o JS de hash do protótipo. O print de login mostra e-mail e senha: a página entrega o panel e a copy, sem os campos de credencial.

## File Change Summary

- `apps/gestao/app/layout.tsx` — root mínimo + Inter + `globals.css`; sai o wrapper 640px e o título único
- `apps/gestao/app/globals.css` — criado (ou reutilizado se o #39 já o tiver); regras de página só em `.publico`
- `apps/gestao/app/(publico)/layout.tsx` — criado
- `apps/gestao/app/(publico)/page.tsx` — home pública (substitui `app/page.tsx`)
- `apps/gestao/app/(publico)/quem-somos/page.tsx` — criado
- `apps/gestao/app/(publico)/contato/page.tsx` — criado
- `apps/gestao/app/(publico)/entrar/page.tsx` — criado
- `apps/gestao/app/(publico)/cadastrar/page.tsx` — criado
- `apps/gestao/app/(publico)/casca.tsx` — criado, Client Component
- `apps/gestao/app/(publico)/textos.ts` — criado
- `apps/gestao/app/(gestao)/layout.tsx` — criado
- `apps/gestao/app/(gestao)/administracao/page.tsx` — stub + Status
- `apps/gestao/app/(gestao)/cadastros/layout.tsx` — wrapper 640px, até o #39
- `apps/gestao/app/(gestao)/cadastros/profissionais/*` — move de `app/cadastros/profissionais/*` (mesmo conteúdo)
- `apps/gestao/app/cadastros/` — removido depois do move
- `apps/gestao/app/page.tsx` — removido (a home passa a ser `(publico)/page.tsx`)
- `apps/gestao/test/site-publico.test.ts` — criado

Nenhum arquivo da API, nenhum SQL. `sessao.ts` só muda de pasta.

## Migrations & compatibilidade

N/A — nenhuma tabela, coluna ou formato em disco. O site é página no app que já existe. Expand/contract não se aplica.

## Rollback

Reverter o merge da PR na `main`. As rotas novas somem; `/` volta ao stub. `/cadastros/profissionais` não depende destas páginas. Sem dado para limpar.

## Verificação pós-deploy

Este é o gate visível (o `node --test` não abre o browser). Abrir `https://<host-da-gestao>/` sem cookie. Conferir o nome Gestão de Saúde, o subtítulo com os quatro públicos e que a URL **não** redireciona para `/entrar`. Seguir nav: `/quem-somos`, `/contato`, `/entrar`, `/cadastrar` abrem (nenhum 404). Em `/entrar` não há campo senha. Em `/cadastrar` o select tem os quatro tipos e não há senha. Abrir `/cadastros/profissionais` e confirmar que o login continua nesse endereço e que **não** há o header público (`.publico`). `/administracao` mostra o stub do painel, sem o header público. Não há query de banco.

## Plano de testes

Comando: `node --experimental-strip-types --test apps/gestao/test/site-publico.test.ts`

O teste importa `apps/gestao/app/(publico)/textos.ts`. Não sobe o Next. Não fala com a API.

| Critério | Caso no arquivo |
| --- | --- |
| 1 | `home fala Gestão de Saúde e os quatro públicos` — `textos.home` contém o nome, o H1, o lead e os quatro títulos; não contém `Painel, mapa e campanha` |
| 2 | `nav aponta para os quatro endereços` — `textos.nav` é `[ { rotulo: "Home", href: "/" }, { rotulo: "Quem somos", href: "/quem-somos" }, { rotulo: "Contato", href: "/contato" }, { rotulo: "Entrar", href: "/entrar" }, { rotulo: "Cadastrar", href: "/cadastrar" }]` |
| 3 | `cadastro pede o tipo do grupo e não pede senha` — `textos.cadastro.tipos` é `["Empresa", "Município", "Condomínio", "Bairro"]`; `textos.cadastro.temSenha === false`; campos = tipo, nome do grupo, responsável, cargo, e-mail |
| 4 | `entrar não coleta senha` — `textos.entrar.temSenha === false`; `textos.entrar.aviso` é a frase do critério 4 |
| 5 | `cadastro e contato não afirmam envio` — `textos.cadastro.aposEnvio` e `textos.contato.aposEnvio` iguais às frases do critério 5 |

O teste de copy não substitui a verificação pós-deploy. Não há e2e neste repo (premissa). Não criar pasta `e2e/`.

## Technical Decisions

- **Profundidade Completa.** Várias rotas e a porta de entrada da gestão. Descartado Lite e Rota curta.
- **Um card, sem filhos.** Os seis pontos cabem em até 8 tasks e a nav precisa nascer completa. Duas fases (home agora, o resto depois) deixavam 404 e não fechavam o critério 2. Descartado um ponto = uma fase.
- **O site público é `apps/gestao`, `/` é a home pública.** Reusa porta 3013, CORS e o app. Descartado `apps/publico`. Descartado `/site` como home.
- **Grupos `(publico)` e `(gestao)`.** Separam casca, CSS e metadata. Descartado um root layout que estiliza cadastros com H1 de 40px.
- **`/administracao` herda o stub; o #39 aponta Home para essa rota.** Sem esse contrato as duas specs escrevem `page.tsx`.
- **`cadastros/` move para `(gestao)/cadastros/`.** Um pai só para o shell do #39. O 640px fica no layout dessa subárvore até o #39. Descartado deixar `cadastros/` irmão de `(gestao)` (o rebase do #39 voltaria o menu ao root).
- **Sem API, sem senha no cadastro, sem senha no Entrar, sem serviço de autenticação no público.** Senha de não-cliente no mesmo origin do token de sessão (`sessionStorage`) foi bloqueio de segurança; o protótipo tem os campos; a spec não renderiza. Persistência e e-mail ficam para um card futuro (não há SMTP). Copy de submit **não** diz “recebemos”.
- **Contato entra na nav.** O protótipo omitiu; o card lista o ponto.
- **Copy literal do protótipo** nas telas que ele tem, salvo credencial no Entrar.
- **Inter via `next/font/google`, pesos 400, 600 e 700, no build.** O protótipo puxa `fonts.googleapis.com` no browser (pesos 560, 650, 750). Descartado o `<link>` em runtime: o visitante não fala com o Google. O fallback da pilha continua `Inter, "Segoe UI", system-ui, sans-serif`.
- **Teste de copy + verificação humana no pós-deploy.** Não há e2e no repo. Inventar Playwright aqui é a primeira suíte do produto, fora deste card.

## Coding Standards

TypeScript no estilo de `apps/gestao/app/page.tsx` da `main`. Copy em `textos.ts`. Client Component: a casca (`usePathname`) e os forms de cadastrar e contato. Home, quem somos e entrar são Server Components. Não adicionar dependência npm. Não criar `apps/publico`. Não editar `sessao.ts`. Não gravar senha, token nem pedido. Não usar hash (`#login`). Não ecoar input de PII depois do submit. Regras globais de página só sob `.publico`. Simplicidade: o HTML do protótipo vira JSX, não um design system novo.

## Pareceres do painel

Painel: `cursor-task` (substituto; Claude CLI indisponível). Duas rodadas. Spec sensível fail-closed (Jev indisponível).

| Papel | Executor | Veredito | Achados |
| --- | --- | --- | --- |
| produto | cursor-task R1 | Aprovar com ajustes | [pm-1] copy “Recebemos” — aplicado (critério 5). [pm-2] teste de copy não mede a tela — aplicado (pós-deploy é o gate). [pm-3] F1 com 404 — aplicado (um card, nav completa). [pm-4] senha teatro no Entrar — aplicado (sem form). |
| produto | cursor-task R2 | Aprovar com ajustes | [pm-5] lead “Use o e-mail” sem campo — aplicado (aviso vira o texto; sem `<form>`/`<input>`). [pm-6] cadastro só honesto depois do submit — aplicado (frase na lead). [pm-7] hints de conta — aplicado (hints sem “já tem conta”). |
| arquiteto | cursor-task R1 | Aprovar com ajustes | [arq-1] dono de `/` vs #39 — aplicado (contrato + grupos). [arq-2] CSS global + 640px — aplicado (`.publico`, 640 só em cadastros). |
| arquiteto | cursor-task R2 | Aprovar com ajustes | [arq-3] `(gestao)` não envolvia cadastros — aplicado (move para `(gestao)/cadastros/`). [arq-4] `.publico` não isolava `body` — aplicado (`body` só reset; seletores prefixados). [arq-5] `app/publico/` colidia com o grupo — aplicado (`(publico)/casca.tsx`). [arq-6] pós-deploy sem checar header em cadastros — aplicado. |
| seguranca | cursor-task R1 | Aprovar com ajustes | [seg-1] senha no `/entrar` — aplicado. [seg-2] teste só em textos — aplicado (`temSenha === false` + pós-deploy). |
| seguranca | cursor-task R2 | Aprovar com ajustes | [seg-3] GET nativo de PII — aplicado (`type="button"`, sem `<form method="get">`). [seg-4] form só com e-mail — aplicado (critério 4: sem `<form>` nem `<input>`). |

Nenhum bloqueante de produto ou segurança ficou em aberto depois da R2. Divergência de recorte (protótipo tem senha; spec não) foi consenso dos três papéis, não média.
