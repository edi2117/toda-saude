# Homepage, login de profissional, primeira senha e estação de atendimento — Spec

## References
- Card: [#104](https://github.com/edi2117/toda-saude/issues/104), repo `edi2117/toda-saude`
- Molde visual e de fluxo: PR #89 (app do paciente) e PR #102 (login da gestão com primeira senha)
- Protótipo: `documentos/prototipo/index.html#atendimento` (no workspace: `/run/media/eddie/reserva/projetos/toda_saude/documentos/prototipo/index.html`, função `atendimento()` nas linhas 679–771, dados em 242–418, CSS em 7–226)
- Especificação: `documentos/ESPECIFICACOES-DAS-APLICACOES.md`, §2 (linhas 187–272)
- Decisões: cofre `decisoes/2026-12-24-a-home-do-atendimento-estacao-sera-construida-no-molde-do-pr.md`, `2026-12-24-a-demanda-de-atendimento-foi-dividida-em-duas-frentes-parale.md`, decisão #46 (esta spec)
- PRD: não há

## Execution
- Repo: `edi2117/toda-saude` (working dir `toda-saude-municipal-ia/` no workspace)
- Base branch: `dev`
- Feature branch: `feat/104-estacao-atendimento`

## Requisitos & critérios de aceite

Termos usados abaixo:
- **papel clínico**: `medicina`, `enfermagem`, `odontologia` ou `apoio`.
- **sessão guardada**: as chaves `todasaude.atendimento.token` e `todasaude.atendimento.usuario` no `sessionStorage` do app de atendimento.
- **revogar**: `DELETE {AUTENTICACAO}/v1/sessoes/atual` com `authorization: Bearer <token>`, e só depois apagar a sessão guardada.

**CA1. Homepage não logada (`/`).**
- Dado um visitante sem sessão guardada, quando abre `/`, então vê a marca Toda Saúde, o título "Estação de Atendimento da UBS", o texto `home.lead` (a §2.1 sem a última frase, "O que for salvo aparece no app daquela pessoa.", porque nesta versão nada chega ao app do paciente), três cartões de papel ("Medicina", "Enfermagem APS", "Serviço social e equipe multi") e um botão "Entrar" que leva a `/entrar`. A página não tem link para `/esqueci-senha`.
- Dado um profissional com sessão guardada e válida (CA2: aceito, sem `UPDATE_PASSWORD`), quando abre `/`, então o botão principal diz "Abrir a estação" e leva a `/estacao`. A homepage não redireciona sozinha.

**CA2. Login (`/entrar`).**
- Dado um profissional com papel clínico, `usuario.perfil = 'profissional'`, `situacao = 'ativo'` e sem senha temporária, quando entra com login e senha certos, então a sessão é guardada e o navegador vai para `/estacao`.
- Dado um profissional com papel clínico, `situacao` igual a `'convite_pendente'` ou `'ativo'` e senha temporária (`acoesRequeridas` contém `UPDATE_PASSWORD`), quando entra, então a sessão é guardada com `primeiraSenha: true` e o navegador vai para `/entrar/primeira-senha`.
- Dada uma conta de papel `cidadao`, `gestao` ou `gestao_unidade`, ou uma conta cujo `usuario.perfil` não é `profissional`, ou cujo papel na autenticação não é clínico, ou com `situacao = 'bloqueado'`, quando entra, então o app pede a revogação no servidor (duas tentativas; se nenhuma for confirmada, a tela acrescenta o aviso `home.saidaPendente`), nada fica no `sessionStorage` e a tela mostra "Esta entrada é só para profissionais ativos da equipe." (403 de conta bloqueada mostra "Esta conta está inativa.").
- Dado login ou senha errados, então a tela mostra "Login ou senha não conferem." e nada é guardado.
- Dado `/entrar` aberto com uma sessão guardada e válida, então o navegador vai direto para `/estacao` (ou para `/entrar/primeira-senha` se houver `UPDATE_PASSWORD`). Com sessão guardada que a API recusa (ex.: vencida), a sessão é revogada e apagada e a tela diz "Sua sessão terminou. Entre de novo." (ou "Esta conta está inativa."), nunca a frase de perfil. Token guardado sem registro de usuário legível conta como sessão ausente.
- Dado `/entrar` aberto com sessão guardada e a API ou a autenticação fora do ar, então a tela mostra "Não foi possível confirmar a sua sessão." com "Tentar novamente", sem apagar nada. Um login novo nesse estado revoga o token antigo depois de guardar o novo.
- `/entrar` não tem link para `/esqueci-senha`. Tem só o texto `entrar.esqueci` ("Esqueceu a senha? A recuperação ainda não está disponível nesta versão. Avise quem opera o sistema."). Até o #40, a estação não aponta caminho de recuperação. A API só reemite senha temporária para `convite_pendente` (`services/api/src/profissionais/profissionais.service.ts:366-367`), e nenhuma tela da gestão chama essa rota para profissional. Só no `dev` existe a redefinição direta `/entrar/esqueci` da gestão, ligada por `RECUPERACAO_DIRETA: "true"` (`services/autenticacao/docker-compose.yml:33`), e a estação não aponta para ela de propósito (ver Technical Decisions).

**CA3. Primeira senha (`/entrar/primeira-senha` e `PUT /atendimento/senha`).**
- Dado um profissional aceito com `UPDATE_PASSWORD`, quando define uma senha nova de 8 a 128 caracteres, igual à confirmação e diferente da temporária, então a API grava a senha definitiva, muda `usuario.situacao` de `convite_pendente` para `ativo` (quando era `convite_pendente`), grava auditoria, a autenticação encerra todas as sessões da conta, o app apaga a sessão guardada e mostra "Senha atualizada. Entre de novo com ela." com link para `/entrar`. Entrando de novo com a senha nova, o profissional chega a `/estacao`.
- Dada a senha nova igual à temporária, então a API responde 400 com "A senha nova precisa ser diferente da temporária." e a tela mostra essa frase.
- Dada uma senha com menos de 8 ou mais de 128 caracteres, ou confirmação diferente, então a tela recusa antes de chamar a API.
- `PUT /atendimento/senha` responde 401 sem token ou com token inválido; 403 "Sem permissão." para conta sem papel clínico ou com `usuario.perfil` diferente de `profissional`; 403 "Esta conta está inativa." para `situacao = 'bloqueado'`; 403 "A senha desta conta já foi trocada." quando a conta não tem senha temporária; 409 "Esta conta está sendo atualizada. Tente de novo em instantes." quando outro envio da mesma conta (ou uma edição da ficha) está em curso; 409 "Muitas trocas de senha ao mesmo tempo. Tente de novo em instantes." quando já há três trocas em curso no servidor; 409 "Não foi possível salvar agora. Tente de novo em instantes." quando o banco ou a leitura da conta na autenticação falham antes de a senha ser enviada; todo 409 mantém a sessão guardada; 502 "Não foi possível atualizar a senha." quando a autenticação não responde em 10 s ou falha, com aviso no log e auditoria `trocar-senha-incerta`. Em todo caso diferente de 200, `usuario.situacao` não muda. A exceção é o erro no `commit` depois de a senha ter sido gravada: aí a situação pode ficar `convite_pendente` ou `ativo`, as duas coerentes com a senha definitiva, e o próximo login converge por `lerEu`. Até lá, uma reemissão de temporária pela gestão ainda passa (risco registrado no item (c) dos pré-requisitos). Dois envios em sequência ou ao mesmo tempo chamam a autenticação uma vez só, salvo depois de uma resposta incerta (502 por timeout), quando um novo envio pode correr junto com a gravação atrasada do primeiro.
- Um 403 na troca (conta inativada ou senha já trocada nesse meio-tempo) revoga a sessão, apaga a sessão guardada e troca o formulário pela mensagem, com link para `/entrar`.
- Um 401 na troca é conferido na autenticação. Sessão vencida apaga a sessão guardada e mostra "Sua sessão terminou. Entre de novo.". Autenticação viva ou indisponível mantém a sessão e mostra "Não foi possível salvar agora. Tente de novo em instantes.".
- Resposta incerta (sem resposta, timeout ou 5xx) revoga a sessão, apaga a sessão guardada e mostra "Não foi possível confirmar a troca. Tente entrar com a senha nova; se não funcionar, entre com a temporária.".
- Enquanto houver `UPDATE_PASSWORD`, abrir `/estacao` leva para `/entrar/primeira-senha`.
- Dado um profissional recém-cadastrado na gestão, a tela da senha temporária mostra o endereço da estação e a frase "Entre na estação com o e-mail do cadastro e esta senha. No primeiro acesso, a estação pede uma senha nova.", sem citar `/entrar/esqueci`.

**CA4. Coerência de papel em `POST /v1/auth/validar`.**
- Dado um token de conta com `usuario.perfil = 'profissional'` e papel na autenticação fora dos clínicos (ex.: `cidadao`), quando chama `POST /v1/auth/validar`, então recebe 403 `{ erro: "sem_permissao", mensagem: "Sem permissão." }`.
- Dado um profissional com papel clínico, então continua recebendo 200 com `perfil: "profissional"`, `situacao` e `acoesRequeridas` (contrato atual preservado). As respostas para `admin`, `gestor` e `paciente` não mudam.

**CA5. Estação (`/estacao`).**
- Sem sessão guardada, `/estacao` leva para `/entrar`. Sessão rejeitada pela API é revogada e leva para `/entrar?motivo=sessao` ("Sua sessão terminou. Entre de novo.") ou, conta bloqueada, `/entrar?motivo=inativa` ("Esta conta está inativa."). Ao voltar o foco para a aba (`visibilitychange` para `visible`), a estação refaz a consulta em segundo plano, no máximo uma vez a cada 60 s, sem desmontar a tela nem perder as condutas da demonstração. Conta recusada nesse meio-tempo (ex.: inativada) cai no mesmo caminho de `/entrar?motivo=…`. Falha de rede na reconsulta só mostra o aviso `estacao.reconsultaFalhou` acima da estação, que continua aberta. API ou autenticação fora do ar (inclusive o 401 que a API devolve quando a autenticação não responde) mostra "Não foi possível confirmar a sua sessão." com "Tentar novamente" e "Sair", sem revogar, sem apagar a sessão guardada e sem mostrar dado da estação.
- Com sessão aceita, o cabeçalho mostra o nome do profissional (ou o e-mail, se o nome vier vazio), o rótulo do papel da conta ("Medicina", "Enfermagem", "Odontologia" ou "Apoio"), a faixa "Modo demonstração clínica" com o texto do item "Textos" abaixo e o botão "Sair".
- "Sair" revoga a sessão no servidor, apaga a sessão guardada e leva para `/`. Depois disso, `GET /v1/sessoes/atual` com o token antigo responde 401. Durante a saída, a estação some na hora e aparece "Saindo… encerrando a sua sessão no servidor.". Se a revogação não for confirmada depois de duas tentativas, a sessão guardada é apagada do mesmo jeito e `/` mostra o aviso `home.saidaPendente`.
- A estação reproduz o protótipo: seletor de ofício ("Médico de família", "Enfermagem APS", "Serviço social") que troca o título e os alertas do copiloto; faixa de sincronização com o app do paciente; fila do dia com os quatro pacientes fictícios do protótipo, busca por nome, CNS ou bairro e selo "Promoção" ou "Prevenção"; cabeçalho clínico do paciente selecionado (nome, idade e fase, CNS, unidade, selo "Perfil sadio" ou "Monitorado", linha de cuidado e texto da classificação); painel do copiloto do papel e do paciente; formulário de conduta com os quatro tipos (Nota de evolução, Nova prescrição, Exame ou vacina, Reclassificar programa) que atualiza o estado na tela e põe a entrada no topo da linha do tempo.
- Medicina, Enfermagem e Serviço social, no mesmo paciente, veem alertas diferentes. Buscar "Helena" mostra só Helena; "708.1104" e "Jardim" mostram só Carlos.
- Cada conduta tem resultado visível: prescrição entra no topo de "Prescrições"; exame ou vacina entra em "Pendências"; reclassificar muda o selo do cabeçalho e a etiqueta da fila; evolução só entra na linha do tempo, sem criar receita nem pendência. Trocar de paciente limpa o formulário.
- Nenhuma conduta simulada sai da tela: o código da estação não chama rede nem grava em `localStorage`, `sessionStorage` ou `indexedDB`. Recarregar a página volta aos dados do protótipo.

## Premissas medidas

Todas rodadas em 24/12/2026 contra o stack `dev` local (checkout `toda-saude-municipal-ia-dev`, `origin/dev` em `003d145`) e contra o código deste worktree em `003d145`.

| Premissa | Como foi medida | Resultado |
|---|---|---|
| `POST {AUTENTICACAO}/v1/sessoes` devolve `token`, `papel`, `nome` e `email` | `curl -X POST localhost:4020/v1/sessoes` com `gestao`/`gestao` | `{"token":…,"contaId":…,"login":"gestao","email":"gestao@todasaude.local","nome":"Semente Gestao","papel":"gestao","expiraEm":…}` |
| `POST /v1/auth/validar` devolve `usuarioId, perfil, situacao, acoesRequeridas, clienteId, clienteNome` | `curl -X POST localhost:4010/v1/auth/validar` com o token acima | `{"usuarioId":…,"perfil":"admin","situacao":"ativo","acoesRequeridas":[],"clienteId":null,"clienteNome":null}` |
| `GET /eu` devolve `tipo, email, situacao, papel`, sem nome | `curl localhost:4010/eu` com o mesmo token | `{"tipo":"administrador","email":"gestao@todasaude.local","situacao":"ativo","papel":"gestao"}` |
| `DELETE /v1/sessoes/atual` encerra a sessão e o token deixa de valer na API | `curl -X DELETE localhost:4020/v1/sessoes/atual` com `origin: http://localhost:3012`, depois `POST /v1/auth/validar` | 200 com `Access-Control-Allow-Origin: http://localhost:3012`; depois 401 `{"erro":"credenciais","mensagem":"Sessão inválida."}` |
| O navegador do app (porta 3012) pode chamar `DELETE` na autenticação e `PUT` na API com `authorization` | preflight `OPTIONS` nas duas | as duas respondem 204, origem 3012 permitida, métodos `GET,HEAD,PUT,PATCH,POST,DELETE`, cabeçalho `authorization` permitido |
| `PUT /atendimento/senha` ainda não existe | `curl -X PUT localhost:4010/atendimento/senha` | 404 `Cannot PUT /atendimento/senha` |
| A autenticação encerra todas as sessões da conta ao gravar senha | leitura de `services/autenticacao/src/aplicacao/contas.ts:40-59` | `definirSenha` grava o hash e chama `repositorioSessoes.apagarDaConta(id)` na linha 58; recusa `SenhaRepetida` quando a temporária é reusada (linhas 48–52) |
| `situacao` de `usuario` só aceita `convite_pendente`, `ativo`, `bloqueado`; inativar usuário grava `bloqueado` | `services/api/migrations/001_cadastro_acesso.sql:12`; `services/api/src/usuarios/usuarios.service.ts:498` | confirmado |
| Cadastro de profissional pela gestão cria `usuario` com `perfil = 'profissional'` e `situacao = 'convite_pendente'` | `services/api/src/profissionais/criar.ts:218-220` | confirmado |
| O `dev` hoje **não** tem profissional pronto para o QA | `select perfil, situacao, count(*) from usuario group by 1,2` e `select papel, senha_temporaria, count(*) from autenticacao_conta group by 1,2` no banco `todasaude` | `usuario`: só `admin/ativo = 2`; `profissional`: 0 linhas; `autenticacao_conta`: 42 contas clínicas (`medicina` 20, `enfermagem` 11, `apoio` 11) com senha temporária e sem linha em `usuario`. O QA cria um profissional pela gestão (ver Verificação pós-deploy) |
| O `dev` tem cliente e unidade para cadastrar o profissional de teste | `select c.nome, count(u.id) from cliente c left join unidade u on u.cliente_id = c.id group by 1` | `Município de São Paulo | 45`; nenhuma unidade sem cliente |
| O app de atendimento hoje é esqueleto | leitura de `apps/atendimento/app/page.tsx:1-11`, `layout.tsx:1-15`, `entrar/page.tsx:1-108` | confirmado: título e `<Status />`; layout com estilo inline e sem `globals.css`; `/entrar` guarda o token antes de validar (linha 22) |
| `POST /v1/auth/validar` hoje não confere papel do profissional | `services/api/src/auth/validar.controller.ts:79-115` | para perfil fora de `admin`/`gestor` (linha 79), só chama `resolverIdentidade` (linha 100) e confere e-mail |
| `parPapelPerfilValido` só conhece `admin` e `gestor` | `services/api/src/auth/guard.ts:97-106` | perfil `profissional` devolve `false` hoje; quem chama (`validar.controller.ts:93`, `gestao-senha.controller.ts:63`, `guard.ts:150`) só chama para `admin`/`gestor` ou depois de exigir papel de gestão |
| O teste atual de validar com profissional segue verde com a regra nova | `services/api/test/clientes-isolamento.test.ts:1791-1804` e o `lerUsuario` do teste (linhas 78–92) | o profissional do teste tem `papeis: ["medicina"]` e `lerUsuario` devolve esses papéis, então a coerência passa |
| `definirSenhaDefinitiva` não tem timeout hoje | `services/api/src/auth/autenticacao.ts:77-108` | o `fetch` da linha 80 não passa `signal` |

## Technical Overview

Três frentes, na mesma branch:

1. **API** (`services/api`): `POST /v1/auth/validar` passa a exigir, para `perfil = 'profissional'`, papel clínico lido da conta na autenticação. Nasce `PUT /atendimento/senha`, no molde de `PUT /gestao/senha`, para o profissional trocar a senha temporária; ele ativa `convite_pendente → ativo` numa transação aberta antes de chamar a autenticação e só faz commit quando ela confirma. `definirSenhaDefinitiva` ganha timeout de 10 s.
2. **Sessão no app** (`apps/atendimento/app/sessao.ts` e `credencial.ts`): login contra a autenticação, depois `POST /v1/auth/validar` e `GET /eu`, decidido por uma função pura (`decidirAcesso`). O token só vai para o `sessionStorage` depois da decisão. Recusa revoga a sessão no servidor antes de apagar o storage.
3. **Telas** (`/`, `/entrar`, `/entrar/primeira-senha`, `/estacao`): identidade visual do protótipo num `globals.css` próprio. A estação roda os dados fictícios do protótipo em memória (`useState`), com lógica pura em `estacao/demo.ts` e marcação em `estacao/estacao-view.tsx`.

## Implementation Details

### API: coerência de papel do profissional

`services/api/src/auth/guard.ts`:
- Exportar `export const PAPEIS_CLINICOS = new Set(["medicina", "enfermagem", "odontologia", "apoio"]);`
- Em `parPapelPerfilValido` (linhas 97–106), antes do `return false` final, acrescentar:
  ```ts
  if (perfil === "profissional") {
    return papeis.length > 0 && papeis.every((papel) => PAPEIS_CLINICOS.has(papel));
  }
  ```
  `admin`, `gestor` e `paciente` não mudam (`paciente` continua `false`, e ninguém o chama com `paciente`).

`services/api/src/auth/validar.controller.ts`:
- Trocar o `if (perfil === "admin" || perfil === "gestor")` (linha 79) por `if (perfil === "admin" || perfil === "gestor" || perfil === "profissional")`. O corpo do ramo fica igual: `lerContaAutenticacao` → erro vira `autenticacao` com o status do erro ou 502; `parPapelPerfilValido(conta.papeis ?? [], perfil)` falso → 403 `sem_permissao`. O ramo `else` (paciente) fica igual.
- O corpo da resposta 200 não muda.

### API: `PUT /atendimento/senha`

Arquivo novo `services/api/src/auth/atendimento-senha.controller.ts`, classe `AtendimentoSenhaController`, no molde de `gestao-senha.controller.ts` (mesmo construtor com `POOL` e `PORTAS`, mesmo `chamar()` que converte `ErroHttp` em `HttpException({ mensagem }, status)`, mesmo `Logger`).

`@Put("atendimento/senha")`, corpo `{ senhaNova?: unknown }`. Passos, nesta ordem:
1. `tokenDoBearer(autorizacao)` vazio → 401 "Sessão inválida.".
2. `this.portas.verificarToken(token)` sem `sub` → 401 "Sessão inválida.".
3. `conta = await lerContaAutenticacao(identidade.sub, this.portas, 5_000)`. Erro 5xx → 409 "Não foi possível salvar agora. Tente de novo em instantes.", porque a senha ainda não foi enviada e a sessão deve ficar. Outro status sobe como veio.
4. `papeis = conta.papeis ?? []`. Se nenhum papel for clínico (`!papeis.some((p) => PAPEIS_CLINICOS.has(p))`) → 403 "Sem permissão.".
5. `select id, perfil, situacao from usuario where conta_id = $1`. Sem linha → 401 "Sessão inválida.".
6. `!parPapelPerfilValido(papeis, row.perfil)` → 403 "Sem permissão." (cobre `perfil` diferente de `profissional`).
7. `row.situacao` fora de `ativo` e `convite_pendente` → 403 "Esta conta está inativa.".
8. `conta.senhaTemporaria !== true` → 403 "A senha desta conta já foi trocada.".
9. `senhaNova` não string, ou com menos de 8 ou mais de 128 caracteres → 400 "A senha nova precisa ter de 8 a 128 caracteres.".
10. `!this.portas.definirSenhaDefinitiva` → 502 "Não foi possível atualizar a senha.".
10a. Teto de trocas simultâneas por processo: um contador no módulo (`let trocasEmCurso = 0`, `const TETO_TROCAS = 3`). Com `trocasEmCurso >= TETO_TROCAS` → 409 "Muitas trocas de senha ao mesmo tempo. Tente de novo em instantes." sem abrir conexão. Senão, incrementa, e um `finally` em volta dos passos 11–12 decrementa. Isso deixa ao menos 7 das 10 conexões padrão do `pg` (`services/api/src/db/pool.ts:7` não define `max`) para o resto da API quando a autenticação trava.
11. Transação (`const cliente = await this.pool.connect()`; `begin`; logo depois, `set local statement_timeout = '5s'`, para nenhuma consulta da transação ficar sem prazo; estouro (`57014`) segue as regras abaixo: antes da troca, 409; no `commit`, incerto):
    - `select situacao from usuario where id = $1 for update nowait`. Erro Postgres `55P03` (`lock_not_available`) → `rollback`, 409 "Esta conta está sendo atualizada. Tente de novo em instantes.". A frase é neutra porque a edição de ficha pela gestão também trava essa linha (`for update of p, u`). Assim, envios repetidos de `PUT /atendimento/senha` da mesma conta prendem no máximo uma conexão. A inativação (`update usuario set situacao = 'bloqueado'` em `inativarUsuario`) e a edição de ficha (`profissionais.service.ts:213`) não usam `nowait`: durante uma troca, elas esperam o lock, até cerca de 15 s, ocupando mais uma conexão. Isso é aceito, e essas rotas não mudam neste card. Se a situação mudou para fora de `ativo`/`convite_pendente` → `rollback`, 403 "Esta conta está inativa.".
    - Com o lock na mão, reler a conta (`lerContaAutenticacao(identidade.sub, this.portas, 5_000)`). `senhaTemporaria !== true` → `rollback`, 403 "A senha desta conta já foi trocada.". Erro 5xx na releitura → `rollback`, 409 "Não foi possível salvar agora. Tente de novo em instantes.", sem auditoria `trocar-senha-incerta`, porque a senha ainda não foi enviada. O 502 de `PUT /atendimento/senha` fica reservado para depois do envio. Isso fecha a corrida de dois envios em sequência, em que o segundo leu a conta antes de o primeiro terminar.
    - Se `convite_pendente`: `update usuario set situacao = 'ativo' where id = $1 and situacao = 'convite_pendente'`; com `rowCount > 0`, buscar `select id from profissional where usuario_id = $1` e, havendo ficha, gravar a mesma auditoria de `services/api/src/eu.ts:46-51` (`ficha 'profissional'`, `acao 'editar'`, `campo 'situacao'`, `'convite_pendente' → 'ativo'`, `autor_id` = `row.id`).
    - `await this.portas.definirSenhaDefinitiva(identidade.sub, senhaNova, 10_000)`. Erro → `rollback`; `lerErroHttp(erro)` com status 400 → 400 com a mensagem dele; qualquer outro → resultado incerto: depois do rollback e do `release`, `logger.warn(\`Troca de senha sem confirmação conta_id=${identidade.sub}\`)` (nunca a senha) e auditoria `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao) values ($1, now(), $2, 'usuario', $2, 'trocar-senha-incerta')` em `try/catch` (falha só loga), e responde 502 "Não foi possível atualizar a senha.". A coluna `acao` é `text` livre (`services/api/migrations/001_cadastro_acesso.sql:38-46`).
    - `commit`. Erro no `commit`, que só acontece depois de a senha já ter sido gravada, também é resultado incerto: tenta `rollback`, marca a conexão para descarte, e segue com o mesmo `logger.warn`, a mesma auditoria `trocar-senha-incerta` e 502 "Não foi possível atualizar a senha.". Nunca sai 500 cru.
    - Erro do banco **antes** de chamar `definirSenhaDefinitiva` (`pool.connect` estourando os 5 s de `connectionTimeoutMillis`, `begin`, `select`, `update`, `insert` da auditoria de situação; o `55P03` já tem regra própria acima): `rollback`, sem auditoria incerta, 409 "Não foi possível salvar agora. Tente de novo em instantes.". A senha não foi enviada, então a sessão continua válida. O mesmo vale para o `select` do passo 5, feito em `this.pool`.
    - `finally`: `cliente.release(descartar)`. `descartar` é `true` quando o `commit` ou o `rollback` falharam, para a conexão com transação aberta nunca voltar ao pool. Erro de `rollback` é engolido (mesmo padrão de `eu.ts:34-38`), mas marca `descartar`.
    - As auditorias de fora da transação (`trocar-senha-incerta` e, no passo 12, `trocar-senha`) usam `this.pool.query` **depois** do `release`. Assim a requisição nunca segura duas conexões ao mesmo tempo. A ordem fica: decidir o resultado dentro do `try`, liberar no `finally`, auditar e responder depois.
12. Depois do commit, auditoria `trocar-senha` igual a `gestao-senha.controller.ts:91-99` (`ficha 'usuario'`, `ficha_id` e `autor_id` = `row.id`), em `try/catch`: falha só loga `Falha ao gravar auditoria trocar-senha conta_id=<sub>` e a resposta continua 200.
13. Responde `{ ok: true }` (200).

Registrar `AtendimentoSenhaController` em `services/api/src/app.module.ts`, logo depois de `GestaoSenhaController` (import na linha 20 e lista de `controllers` na linha 50).

`services/api/src/auth/autenticacao.ts`:
- `definirSenhaDefinitiva` (linhas 77–108) ganha um terceiro parâmetro opcional, `prazoMs?: number`, também no tipo de `PortasAutenticacao` (`services/api/src/auth/portas.ts`: `definirSenhaDefinitiva?(id: string, senha: string, prazoMs?: number): Promise<void>`). Com ele, o `fetch` da linha 80 recebe `signal: AbortSignal.timeout(prazoMs)`. Só `PUT /atendimento/senha` passa `10_000`. `PUT /gestao/senha` continua chamando com dois argumentos, sem prazo, como hoje, para não perder a auditoria de uma troca lenta mas bem-sucedida de conta privilegiada. O timeout cai no `catch` já existente e vira 502 "Não foi possível atualizar a senha.".
- `enviar` (linhas 152–176) **não muda**. Pôr prazo em `atualizarLogin` soltaria o lock da ficha com o PATCH ainda correndo na autenticação, e isso abre corrida pior que a espera de hoje (ver Pareceres, rodada 8). A edição de ficha continua segurando o lock sem prazo, como hoje, e o profissional que tentar trocar a senha nesse intervalo recebe o 409 neutro.
- `pedir` (linhas 140–150) ganha um terceiro parâmetro opcional, `prazoMs?: number`. Com ele, `fetch(url, { ...init, signal: AbortSignal.timeout(prazoMs) })`, e o `resposta.json()` da linha 149 entra num `try` próprio que lança `ErroHttp(502, "Não foi possível confirmar o login.")`, porque o sinal também aborta a leitura do corpo. Sem ele, nada muda. `lerUsuario` ganha `prazoMs?` e o repassa a `pedir`, também no tipo `PortasAutenticacao` (`lerUsuario(sub: string, prazoMs?: number)`). `lerContaAutenticacao` (`guard.ts:84-95`) ganha `prazoMs?` e o repassa. Só `PUT /atendimento/senha` passa `5_000`, na leitura do passo 3 e na releitura com lock. `verificarToken` e `lerAcoesRequeridas` ficam sem prazo, como hoje. Assim, nenhuma outra rota muda de comportamento, e a gestão não passa a receber 401 por lentidão (ela só apaga o token local no 401, `apps/gestao/app/cadastros/profissionais/sessao.ts:65-67`).
- Prazo total de `PUT /atendimento/senha`, no pior caso, supondo `verificarToken` respondendo (ele continua sem prazo, como hoje; se travar além de 45 s, o app trata como incerto, embora a senha não tenha sido enviada, e a pessoa entra com a temporária, que ainda vale): 5 s (folga para `verificarToken`) + 5 s (leitura da conta) + 5 s (espera do pool no `select` do passo 5) + 5 s (espera do pool no `connect` do passo 11) + 5 s (releitura, com lock) + 10 s (troca, com lock) + 5 s (espera do pool na auditoria depois do `release`) = 40 s. O lock dura no máximo 15 s mais o `statement_timeout` de cada consulta da transação (5 s). O `select` do passo 5 e as auditorias fora da transação rodam em `this.pool` sem `statement_timeout` próprio, então esse teto supõe um banco que responde. O app espera 45 s.

### App: textos

Arquivo novo `apps/atendimento/app/textos.ts`, com `export const` de todas as frases das telas, no padrão de `apps/gestao/app/(publico)/textos.ts`:

- `home`: `kicker: "Toda Saúde · Atendimento"`, `h1: "Estação de Atendimento da UBS"`, `lead: "A estação da equipe na UBS e na busca ativa. O prontuário é um só. O roteiro da consulta muda com o ciclo de vida e com o papel de quem atende."`, `papeis: [{ titulo: "Medicina", texto: "Médico ou médica de família. Desvio de parâmetro, meta de controle e manutenção de quem está em promoção." }, { titulo: "Enfermagem APS", texto: "Caderneta, rastreamento, pé diabético, queda, puericultura e pré-natal." }, { titulo: "Serviço social e equipe multi", texto: "Moradia, trabalho, CadÚnico, rede de apoio e grupos comunitários." }]`, `entrar: "Entrar"`, `abrir: "Abrir a estação"`, `rodape: "Acesso só para profissionais cadastrados pela gestão do município."`, `saidaPendente: "Você saiu deste navegador, mas o servidor não confirmou o fim da sessão. Ela expira sozinha; se o computador é compartilhado, feche o navegador."`. A mesma frase é reusada em `/entrar` (`entrar.saidaPendente` aponta para `home.saidaPendente`).
- `entrar`: `kicker: "Acesso da equipe"`, `h1: "Entrar"`, `login: "E-mail"`, `loginDica: "Use o e-mail do seu cadastro."`, `senha: "Senha"`, `botao: "Entrar"`, `enviando: "Entrando…"`, `esqueci: "Esqueceu a senha? A recuperação ainda não está disponível nesta versão. Avise quem opera o sistema."`, `erroCredencial: "Login ou senha não conferem."`, `erroPerfil: "Esta entrada é só para profissionais ativos da equipe."`, `erroInativa: "Esta conta está inativa."`, `sessaoTerminou: "Sua sessão terminou. Entre de novo."`, `erroServico: "Serviço de login indisponível. Tente novamente."`.
- `primeiraSenha`: `encerrada: "Não é possível trocar a senha desta conta. Entre de novo."`, `kicker: "Primeiro acesso"`, `h1: "Crie sua senha"`, `lead: "Defina uma senha nova de 8 a 128 caracteres, diferente da temporária."`, `nova: "Senha nova"`, `confirmar: "Confirmar senha nova"`, `botao: "Guardar senha"`, `enviando: "Guardando…"`, `tamanho: "A senha nova precisa ter de 8 a 128 caracteres."`, `diferentes: "As senhas não conferem."`, `incerto: "Não foi possível confirmar a troca. Tente entrar com a senha nova; se não funcionar, entre com a temporária."`, `concluido: "Senha atualizada. Entre de novo com ela."`, `voltar: "Voltar ao login"`.
- `estacao`: `demoTitulo: "Modo demonstração clínica"`, `demoTexto: "Pacientes fictícios do protótipo. As condutas ficam só nesta tela, não vão para o prontuário nem para o app do paciente e somem ao recarregar. O prontuário real ainda não está disponível nesta versão."`, `syncTitulo: "Sincronização com o app do paciente"`, `syncTexto: (nome: string) => \`No produto, receita, exame e reclassificação aparecem na hora no app de ${nome}. Nesta demonstração, nada sai desta tela.\``, `sair: "Sair"`, `erroSessao: "Não foi possível confirmar a sua sessão."`, `tentar: "Tentar novamente"`, `carregando: "Confirmando a sua sessão…"`, `saindo: "Saindo… encerrando a sua sessão no servidor."`, `reconsultaFalhou: "Não conseguimos reconfirmar a sua sessão agora. A demonstração continua aberta; tentamos de novo quando você voltar a esta aba."`, `condutaRessalva: "Nesta demonstração, todos os ofícios veem os quatro tipos de conduta, e a prescrição sai com validade fixa de 90 dias. No produto, a prescrição segue o conselho e o protocolo."`, `oficioAviso: (oficio: string) => \`Sua profissão ainda não tem roteiro próprio nesta demonstração. A estação abriu no de ${oficio}.\``.

### App: sessão e credencial

Arquivo novo `apps/atendimento/app/sessao.ts` (sem `"use client"`; só funções):
```ts
export const CHAVE_TOKEN = "todasaude.atendimento.token";
export const CHAVE_USUARIO = "todasaude.atendimento.usuario";
export const PAPEIS_CLINICOS = ["medicina", "enfermagem", "odontologia", "apoio"] as const;
export type PapelClinico = (typeof PAPEIS_CLINICOS)[number];
export type UsuarioAtendimento = { nome: string; email: string; papel: PapelClinico; situacao: "ativo" | "convite_pendente"; primeiraSenha: boolean };
export function urlDaApi(): string        // NEXT_PUBLIC_API_URL ?? "http://localhost:4010"
export function urlDaAutenticacao(): string // NEXT_PUBLIC_AUTENTICACAO_URL ?? "http://localhost:4020"
export function lerToken(): string | null
export function lerUsuario(): UsuarioAtendimento | null   // JSON inválido → null
export function guardarSessao(token: string, usuario: UsuarioAtendimento): void
export function esquecerSessao(tokenEsperado?: string): void // remove as duas chaves; com tokenEsperado, só remove se lerToken() === tokenEsperado
export function ehPapelClinico(valor: unknown): valor is PapelClinico
export function estadoGuardado(token: string | null, usuario: UsuarioAtendimento | null):
  "nenhuma" | "orfa" | "ok"   // sem token → nenhuma; token sem usuario legível com papel clínico → orfa; senão ok
```
Toda tela que lê a sessão guardada chama `estadoGuardado(lerToken(), lerUsuario())` antes de `consultarAcesso`. `orfa` (aba aberta antes deste deploy, que só gravava o token, ou registro corrompido) → `revogar(token)` em melhor esforço e `esquecerSessao()`, e a tela segue como `nenhuma`, sem frase de perfil. `/estacao` e `/entrar/primeira-senha` mandam para `/entrar`. **Exceção:** a homepage, que nunca revoga nem apaga, trata `orfa` só mostrando "Entrar", e a limpeza fica para `/entrar`.
Toda leitura de `sessionStorage` fica em `try/catch` e devolve `null` em erro.

Função pura (no mesmo arquivo), sem acesso a rede nem storage:
```ts
export type RespostaValidar = { status: number; corpo: unknown };
export type RespostaEu = { status: number; corpo: unknown } | null;
export type Decisao =
  | { tipo: "estacao"; situacao: "ativo"; papel: PapelClinico }
  | { tipo: "primeira-senha"; situacao: "ativo" | "convite_pendente"; papel: PapelClinico }
  | { tipo: "recusar"; motivo: "perfil" | "inativa" }  // conta errada: revogar
  | { tipo: "indisponivel" };                            // rede ou 5xx: não revogar
export function decidirPorValidar(papelConta: unknown, validar: RespostaValidar): Decisao | null
export function decidirAcesso(papelConta: unknown, validar: RespostaValidar, eu: RespostaEu): Decisao
```
`sessao.ts` não importa nenhum outro módulo (nem `textos.ts`): as telas traduzem `motivo` em frase (`perfil` → `entrar.erroPerfil`; `inativa` → `entrar.erroInativa`). Assim `node --test` carrega o arquivo sem resolver import sem sufixo.
Regras de `decidirAcesso`, na ordem:
`decidirPorValidar` cobre os passos 1–5 e devolve `null` quando é preciso olhar `/eu`. `decidirAcesso` é `decidirPorValidar(...) ?? <passos 6–8>`.
1. `papelConta` não clínico → `recusar`/`perfil`.
2. `validar.status` 401 → `recusar`/`perfil`; 403 com `corpo.erro === "conta_inativa"` → `recusar`/`inativa`; outro 403 → `recusar`/`perfil`; outro status diferente de 200 → `indisponivel`.
3. `corpo.perfil !== "profissional"` → `recusar`/`perfil`.
4. `corpo.situacao` fora de `ativo`/`convite_pendente` → `recusar`/`inativa`.
5. `acoesRequeridas` (array de strings) contém `UPDATE_PASSWORD` → `primeira-senha` com a `situacao` e o `papelConta`. `eu` é ignorado.
6. `eu` nulo, ou `eu.status` 5xx → `indisponivel`; `eu.status` 401 → `indisponivel` (o validar acabou de aceitar o mesmo token, então um 401 aqui é a autenticação engasgando em `abrirSessao`); `eu.status` 403 → `recusar`/`perfil`; outro diferente de 200 → `indisponivel`.
7. `eu.corpo.situacao !== "ativo"` ou `!ehPapelClinico(eu.corpo.papel)` → `recusar`/`perfil`.
8. Senão → `estacao` com `papel = eu.corpo.papel`.

Arquivo novo `apps/atendimento/app/credencial.ts` (rede; usa `sessao.ts`). Todo `fetch` leva `signal: AbortSignal.timeout(10_000)`, exceto o `PUT /atendimento/senha`, que leva `AbortSignal.timeout(45_000)` para caber no pior caso da API (40 s, ver acima) e receber o 502 dela:
```ts
export async function revogar(token: string): Promise<boolean>
  // DELETE {auth}/v1/sessoes/atual com Bearer. 2xx ou 401 → true (a sessão não vale mais). Rede, timeout ou 5xx → uma nova
  // tentativa; falhou de novo → false. Nunca lança.
export async function sairDaEstacao(): Promise<boolean>
  // token = lerToken(); confirmado = token ? await revogar(token) : true; esquecerSessao() sempre; devolve confirmado.
export async function consultarAcesso(token: string, papelConta: unknown, contexto: "login" | "sessao"): Promise<Decisao>
  // entrarComSenha usa "login"; homepage, /entrar ao abrir, /entrar/primeira-senha e /estacao usam "sessao".
  // 1. POST {api}/v1/auth/validar com Bearer. Rede → indisponivel.
  // 2. validar 401: a API devolve 401 também quando a autenticação engasga (verificarToken devolve null em erro,
  //    services/api/src/auth/autenticacao.ts:32-42). Conferir GET {auth}/v1/sessoes/atual com Bearer:
  //    401 → segue com o 401 da API (recusar); rede, timeout ou 5xx → indisponivel;
  //    200 → repetir POST /v1/auth/validar uma vez e usar a segunda resposta. Se vier 401 de novo: contexto "login" → recusar
  //    (conta sem linha em usuario); contexto "sessao" → indisponivel (não revoga uma sessão que a autenticação diz valer).
  // 3. d = decidirPorValidar(papelConta, validar); d diferente de null → d.
  // 4. GET {api}/eu com Bearer (rede → eu = null) e devolve decidirAcesso(papelConta, validar, eu).
export type ResultadoEntrar =
  | { tipo: "estacao" } | { tipo: "primeira-senha" }
  | { tipo: "erro"; mensagem: string; revogacaoPendente?: boolean };
export async function entrarComSenha(login: string, senha: string): Promise<ResultadoEntrar>
  // 1. POST {auth}/v1/sessoes { login, senha }. Rede → erro(erroServico). 401 → erro(erroCredencial). Outro !ok → erro(erroServico).
  //    Corpo sem token string → erro(erroServico).
  // 2. decisao = await consultarAcesso(token, corpo.papel, "login").
  // 3. recusar → confirmado = await revogar(token); erro(frase do motivo). indisponivel → confirmado = await revogar(token); erro(erroServico).
  //    Em erro, o resultado leva revogacaoPendente: !confirmado; a tela acrescenta home.saidaPendente quando true.
  // 4. anterior = lerToken().
  // 5. estacao / primeira-senha → guardarSessao(token, { nome: corpo.nome ?? "", email: corpo.email ?? "", papel, situacao, primeiraSenha }) ; só **depois** de guardar, se `anterior` existir e for diferente do novo, `revogar(anterior)` em melhor esforço (resultado ignorado); devolve o tipo.
export type ResultadoTroca = { tipo: "ok" } | { tipo: "erro"; mensagem: string } | { tipo: "encerrada"; mensagem: string; revogacaoPendente: boolean } | { tipo: "sessaoTerminou" } | { tipo: "incerto"; revogacaoPendente: boolean };
export async function trocarPrimeiraSenha(senhaNova: string): Promise<ResultadoTroca>
  // PUT {api}/atendimento/senha { senhaNova } com Bearer. 200 → esquecerSessao(); ok.
  // 400 ou 409 com corpo.mensagem string → erro(mensagem) (sessão continua guardada).
  // 403 → confirmado = await revogar(token); esquecerSessao(); encerrada(mensagem da API ou primeiraSenha.encerrada, revogacaoPendente: !confirmado).
  // 401 → a API recusa antes de enviar a senha (passos 1, 2 e 5). Conferir GET {auth}/v1/sessoes/atual: 401 → esquecerSessao();
  //   sessaoTerminou (a tela mostra entrar.sessaoTerminou com link para /entrar); 200, 5xx ou rede → erro("Não foi possível salvar agora. Tente de novo em instantes."), sessão mantida.
  // Rede, timeout ou 5xx no PUT → await revogar(token); esquecerSessao(); incerto.
```

### App: casca visual

- `apps/atendimento/app/globals.css` (novo): portar do protótipo as variáveis de `:root` (linhas 8–24), as regras de base (`*`, `html, body`, `body`, `button, input, select, textarea`, `button`), `.toast`, `.role button` e `.role button.on` (linhas 74–80, só o seletor `.role`), `.section-title`, `.row`, `.btn`, `.btn-ghost`, `.tag`, `.tag.amber`, `.tag.teal`, e todo o bloco "desktop apps" das linhas 163–206 sem `.kpis`, `.kpi`, `.mapwrap`, `.district`, `.lower`, `.bars`, `.pair`, `.legend`, `.dot`, e o `@media (max-width: 980px)` só com `.toprow, .split, .fields`. Acrescentar a casca do topo (`.shell`, `.brand`, `.brand strong`, `.brand span`, linhas 34–41) e as classes das telas de acesso no molde de `apps/paciente/app/globals.css`: `.login-screen`, `.login-card`, `.login-brand`, `.brand-mark`, `.login-eyebrow`, `.field`, `.login-error`, `.login-note`, `.login-btn`, `.login-foot`, `.link-btn`, `.load-screen`, `.spinner`, `.error-screen`, `.erro-box`, com as cores do protótipo (`--teal`, `--navy`). Para a homepage: `.hero`, `.papeis` (grid de 3 colunas, 1 coluna abaixo de 980 px), `.papel-card`, `.demo-faixa` (fundo `--amber-bg`, texto `--amber`, borda 1px `#fdba74`, raio 14px).
- `apps/atendimento/app/layout.tsx`: `import "./globals.css";`, `metadata = { title: "Toda Saúde — Atendimento", description: "Estação da equipe na UBS." }`, `<body>{children}</body>` sem estilo inline nem `div` de margem.
- Remover `apps/atendimento/app/status.tsx` (só a homepage o usa hoje, `page.tsx:1`).

### App: telas

Todas as páginas com estado são `"use client"`.

**`apps/atendimento/app/page.tsx` (homepage).** Header `.shell` com a marca ("Toda Saúde" / "Atendimento"). Seção `.hero` com `home.kicker`, `home.h1`, `home.lead` e o botão principal. Grid `.papeis` com os três `home.papeis`. Rodapé com `home.rodape`. No `useEffect`: `token = lerToken()`; sem token → botão `home.entrar` para `/entrar`; com token → `consultarAcesso(token, lerUsuario()?.papel, "sessao")`; decisão `estacao` → botão `home.abrir` para `/estacao`; qualquer outra → `home.entrar`. A homepage não revoga nem apaga nada e não redireciona. Enquanto consulta, o botão mostra `home.entrar`. Com `?saida=pendente` na URL (`new URLSearchParams(window.location.search)`), mostra acima do hero um `p.demo-faixa[role=status]` com `home.saidaPendente`.

**`apps/atendimento/app/entrar/page.tsx`** (reescrito). Layout `.login-screen` > `.login-card` no molde de `apps/paciente/app/entrar/page.tsx:69-124`, com a marca "Toda Saúde" / "Estação de atendimento", `entrar.kicker`, `entrar.h1`, campos `login` (rótulo `entrar.login`, dica `p.login-note` com `entrar.loginDica`, `type="text"`, `autoComplete="username"`; o login do profissional é o e-mail, `services/api/src/profissionais/criar.ts:195`) e `senha` (`type="password"`, `autoComplete="current-password"`), erro em `p.login-error[role=alert]`, botão `.login-btn` com `entrar.botao`/`entrar.enviando` e `p.login-foot` com `entrar.esqueci` (texto, sem link). Ao abrir: se houver token, `consultarAcesso(token, lerUsuario()?.papel, "sessao")`. A decisão só é aplicada se `lerToken()` ainda for o token consultado, e o `recusar` chama `esquecerSessao(token)` (com o token consultado) depois do `await revogar`, para não apagar uma sessão que o formulário acabou de criar nesse meio-tempo; `estacao` → `window.location.assign("/estacao")`; `primeira-senha` → `/entrar/primeira-senha`; `recusar` → `confirmado = await revogar(token)`, `esquecerSessao()` e mostra `entrar.sessaoTerminou` (motivo `perfil`) ou `entrar.erroInativa` (motivo `inativa`), mais `home.saidaPendente` se `!confirmado`. `entrar.erroPerfil` fica só para o envio do formulário. `indisponivel` → fica na tela, sem mexer no storage, e mostra `estacao.erroSessao` em `p.login-note[role=status]` com um botão `estacao.tentar` que refaz a consulta. Lê também a URL: `?motivo=sessao` → `entrar.sessaoTerminou`; `?motivo=inativa` → `entrar.erroInativa`; `?saida=pendente` → `home.saidaPendente`, em `p.login-note[role=status]`. Ao enviar: login e senha vazios → `entrar.erroCredencial` sem chamar rede; senão `entrarComSenha`; `estacao` → `/estacao`; `primeira-senha` → `/entrar/primeira-senha`; `erro` → mostra a mensagem.

**`apps/atendimento/app/entrar/primeira-senha/page.tsx`** (novo). Mesmo layout. Ao abrir: sem token → `/entrar`; com token → `consultarAcesso(token, lerUsuario()?.papel, "sessao")`; `estacao` → `/estacao`; `recusar` → `confirmado = await revogar(token)`, `esquecerSessao()`, `/entrar?motivo=<perfil→sessao | inativa>` mais `&saida=pendente` quando `!confirmado`; `indisponivel` → mostra `estacao.erroSessao` com link `primeiraSenha.voltar`; `primeira-senha` → mostra o formulário. Formulário: `senha-nova` e `confirmar-senha` (`type="password"`, `autoComplete="new-password"`), validação local (tamanho 8–128 → `primeiraSenha.tamanho`; diferentes → `primeiraSenha.diferentes`), depois `trocarPrimeiraSenha`. `ok` → troca o formulário por `primeiraSenha.concluido` e link "Entrar" para `/entrar`. `erro` → mostra a mensagem e mantém o formulário. `encerrada` → troca o formulário pela mensagem (e por `home.saidaPendente` se `revogacaoPendente`), com link para `/entrar`. `sessaoTerminou` → mostra `entrar.sessaoTerminou` com link para `/entrar`. `incerto` → mostra `primeiraSenha.incerto` (e `home.saidaPendente` se `revogacaoPendente`) com link para `/entrar`. O botão "Voltar ao login" chama `sairDaEstacao()` e vai para `/entrar`, ou para `/entrar?saida=pendente` quando ela devolve `false`.

**`apps/atendimento/app/estacao/page.tsx`** (novo). Estados `carregando | pronto | indisponivel`. No `useEffect`: sem token → `window.location.replace("/entrar")`; com token → `consultarAcesso(token, lerUsuario()?.papel, "sessao")`; `primeira-senha` → `/entrar/primeira-senha`; `recusar` → `confirmado = await revogar(token)`, `esquecerSessao()`, `window.location.replace("/entrar?motivo=<perfil→sessao | inativa>" + (confirmado ? "" : "&saida=pendente"))`; `indisponivel` → tela `.error-screen` com `estacao.erroSessao`, "Tentar novamente" (refaz a consulta) e "Sair" (mesma ação de `aoSair`); `estacao` → `pronto`. Em `carregando`, só `.load-screen` com `estacao.carregando`; nenhum dado clínico é renderizado antes de `pronto`. Em `pronto`, renderiza `<EstacaoView usuario={usuario} aoSair={...} />`, com `usuario = { ...lerUsuario(), papel: decisao.papel }`. Quando `decisao.papel` difere do guardado (o CBO mudou na gestão), regrava `todasaude.atendimento.usuario` com `guardarSessao(token, usuario)`. Assim, rótulo, ofício inicial e autoria seguem o papel atual da ficha. onde `aoSair` faz `const confirmado = await sairDaEstacao()` e `window.location.assign(confirmado ? "/" : "/?saida=pendente")`. Ao clicar em "Sair", a página liga `saindoRef.current = true`, e qualquer decisão de `consultarAcesso` que chegue com ele ligado ou depois do unmount é ignorada. Assim, uma reconsulta em curso não manda para `/entrar?motivo=sessao`. A página troca a estação na hora por `.load-screen` com `estacao.saindo`, antes de chamar `sairDaEstacao` (até duas tentativas de 10 s). A ordem revogar → apagar storage → navegar se mantém.

Reconsulta em segundo plano, no mesmo `page.tsx`: um `useEffect` registra `document.addEventListener("visibilitychange", …)` e o remove no retorno (limpeza no unmount). Com `document.visibilityState === "visible"`, estado `pronto`, nenhuma consulta em curso (`useRef<boolean>`) e mais de 60 s desde a última consulta (`useRef<number>` com `Date.now()`), chama `consultarAcesso(token, papel, "sessao")` **sem** voltar a `carregando`. `estacao` → nada muda; `primeira-senha` ou `recusar` → mesmo tratamento da abertura (redireciona); `indisponivel` → mantém `<EstacaoView>` montada e mostra acima dela `p.demo-faixa[role=alert]` com `estacao.reconsultaFalhou`, que some na próxima reconsulta bem-sucedida.

**`apps/atendimento/app/estacao/estacao-view.tsx`** (novo, `"use client"`). Recebe `{ usuario: UsuarioAtendimento | null; aoSair: () => void | Promise<void> }`. Estado só em `useState`: `pacientes` (cópia de `PACIENTES_DEMO` feita com `structuredClone` na montagem), `pacienteId` (inicial `"mariana"`, como `state.patientId` do protótipo, linha 418), `oficio` (inicial `oficioInicial(usuario?.papel)`), `busca`, `tipoConduta` (inicial `"evolucao"`), os campos do formulário, `aviso` (texto do toast, some em 3 s). Marcação, de cima para baixo, com as classes do protótipo:
1. `header.shell`: marca "Toda Saúde" / "Estação de atendimento"; à direita, `usuario.nome || usuario.email`, o rótulo `ROTULO_PAPEL[usuario.papel]` e `button.btn-ghost` "Sair".
2. `div.demo-faixa[role=note]`: `<strong>{estacao.demoTitulo}</strong>` e `estacao.demoTexto`.
3. `div.desk` > `div.toprow`: `section.panel` com `h2` "Estação de atendimento", `p.hint` "O copiloto muda com o ofício. O prontuário é o mesmo." e `div.role` com três botões (`OFICIOS`), o ativo com classe `on` e `aria-pressed`; com `usuario.papel` igual a `odontologia` ou `apoio`, `p.hint` com `estacao.oficioAviso(OFICIOS do oficioInicial)` abaixo dos botões; `aside.sync` com `<b>{estacao.syncTitulo}</b>` e `estacao.syncTexto(paciente.short)`.
4. `div.split`: `aside.panel` com `h2` "Fila do dia", `p.hint` "Busca por nome, CNS ou bairro", `input.search` (`aria-label="Buscar na fila"`, `placeholder="Buscar"`) e um `button.qbtn` por paciente de `filtrarFila(pacientes, busca)` (nome em `b`, idade em `span`, `span.tag` `teal` "Promoção" se `status === "sadio"`, senão `amber` "Prevenção"; `on` no selecionado). Fila vazia → `p.hint` "Ninguém na fila com essa busca.". O paciente selecionado continua no painel mesmo fora do filtro, como no protótipo.
5. `section.panel`: `div.person` com `h2` nome, `p.hint` `"{age} · CNS {cns} · {district} · Tipo sanguíneo {blood}"` e `span.tag` (`teal` "Perfil sadio" ou `amber` "Monitorado"); `p.hint` `"Linha de cuidado: {program}. {ai}"`; `div.copilot` com `strong` `TITULOS_COPILOTO[oficio]` e `ul` de `paciente.copilot[oficio]`; `form` de conduta (`select` `Conduta` com os quatro tipos; campos de `CAMPOS_CONDUTA[tipo]`; `textarea` "Orientação ao paciente e à equipe" `required`; `p.hint` com `estacao.condutaRessalva`; `button.btn` "Salvar na demonstração"); `div.section-title` "Prescrições" com um `div.note` por item de `prescricoes` (`b` nome, `p.hint` `"{dosage} · validade: {until}"`); `div.section-title` "Pendências" com um `div.note` por item de `recomendacoes` cujo `status` é `"Pendente"` (`span.tag.amber` com `cat`, `b` título, `span.hint` `due`); nenhuma → `p.hint` "Sem pendências."; `div.section-title` "Linha do tempo" e um `div.note` por entrada (`span.tag` com o papel, `b` autor, `span.hint` data, `p.hint` texto).
6. `div.toast` visível quando há `aviso` (`role="status"`).
Trocar de paciente na fila limpa `campo1`, `campo2`, `orientacao` e o erro do formulário. Trocar o tipo de conduta limpa `campo1` e `campo2`. Quando o campo é `select` (`recomendacao`: "Exame"; `programa`: `"sadio"`), ele começa com o valor da primeira opção, para o que a tela mostra ser o que vai para `aplicarConduta`.
Ao enviar: `resultado = aplicarConduta(paciente, { tipo, campo1, campo2, orientacao }, oficio, usuario?.nome ?? "", usuario ? ROTULO_PAPEL[usuario.papel] : "")`; `erro` → mostra no formulário em `p.login-error`; `ok` → substitui o paciente na lista, limpa os campos e põe `resultado.aviso` no toast.
Este arquivo não importa valor nenhum de `credencial.ts` nem de `sessao.ts` (recebe tudo por props); de `sessao.ts` só pode vir `import type { UsuarioAtendimento }`. Não usa `fetch`, `localStorage`, `sessionStorage` nem `indexedDB`.

**`apps/atendimento/app/estacao/demo.ts`** (novo, só dados e funções puras):
```ts
export type Oficio = "medico" | "enfermeiro" | "assistente_social";
export type Nota = { role: string; author: string; date: string; text: string };
export type PacienteDemo = {
  id: string; short: string; name: string; age: string; cns: string; district: string; blood: string;
  status: "sadio" | "monitorado"; program: string; ai: string;
  copilot: Record<Oficio, string[]>;
  prescricoes: { id: string; name: string; dosage: string; until: string }[];
  recomendacoes: { id: string; cat: string; title: string; due: string; status: string }[];
  notes: Nota[];
};
export const PACIENTES_DEMO: PacienteDemo[]   // lucas, mariana, carlos, helena, nessa ordem, copiando do protótipo (linhas 242–418) só os campos do tipo acima, textos idênticos
export const OFICIOS: [Oficio, string][] = [["medico","Médico de família"],["enfermeiro","Enfermagem APS"],["assistente_social","Serviço social"]];
export const TITULOS_COPILOTO: Record<Oficio, string>  // textos do protótipo, linha 683
export const AUTORIA: Record<Oficio, [string, string]>  // protótipo linha 751: ["Medicina","Equipe médica"], ["Enfermagem","Equipe de enfermagem"], ["Serviço Social","Equipe social"]
export const ROTULO_PAPEL: Record<PapelClinico, string> // medicina "Medicina", enfermagem "Enfermagem", odontologia "Odontologia", apoio "Apoio"
export type TipoConduta = "evolucao" | "prescricao" | "recomendacao" | "programa";
export const TIPOS_CONDUTA: [TipoConduta, string][]  // Nota de evolução, Nova prescrição, Exame ou vacina, Reclassificar programa
export const CAMPOS_CONDUTA: Record<TipoConduta, ...> // rótulos, placeholders e tipo (input/select) do protótipo, linhas 733–744
export function oficioInicial(papel: unknown): Oficio  // medicina→medico, enfermagem→enfermeiro, apoio→assistente_social, odontologia e o resto→medico
export function normalizar(texto: string): string      // NFD, sem acento, minúsculas, trim
export function filtrarFila(lista: PacienteDemo[], termo: string): PacienteDemo[]
export type Conduta = { tipo: TipoConduta; campo1: string; campo2: string; orientacao: string };
export function aplicarConduta(paciente: PacienteDemo, conduta: Conduta, oficio: Oficio, autor: string, rotuloPapel: string):
  | { tipo: "ok"; paciente: PacienteDemo; aviso: string } | { tipo: "erro"; mensagem: string };
```
`filtrarFila`: termo normalizado vazio → lista inteira; senão inclui quem tem `normalizar(name + " " + cns + " " + district)` contendo o termo normalizado, ou, quando o termo tem só dígitos, pontos e espaços e ao menos 3 dígitos, quem tem os dígitos do `cns` contendo os dígitos do termo.

`aplicarConduta`, sem mutar a entrada (devolve cópia):
- `orientacao.trim()` vazio → `erro` "Descreva a conduta.". `evolucao` exige `campo1`; os outros exigem `campo1` e `campo2`; faltando → `erro` "Preencha os campos da conduta.".
- Entrada da linha do tempo: `{ role: AUTORIA[oficio][0], author, date: "Agora", text }`, no topo de `notes`. `author` é `"{autor} ({rotuloPapel})"` quando os dois vêm preenchidos, só `autor` quando falta o rótulo, e `AUTORIA[oficio][1]` quando `autor` vem vazio. Assim a fisioterapeuta que escreve com o ofício "Serviço social" aparece como "Serviço Social · Ana Souza (Apoio)", e não como assistente social.
- `prescricao`: nova linha no topo de `prescricoes` `{ id: "rx" + (prescricoes.length + 1), name: campo1, dosage: campo2, until: "90 dias" }`; texto `"Prescrição: {campo1} ({campo2}). {orientacao}"`; aviso `"Prescrição registrada na demonstração. No produto, ela vai para o app de {short}."`.
- `recomendacao`: nova linha no topo de `recomendacoes` `{ id: "rc" + (n + 1), cat: campo1, title: campo2, due: "Solicitado pela equipe", status: "Pendente" }`; texto `"{campo1}: {campo2}. {orientacao}"`; aviso `"Pendência registrada na demonstração. No produto, ela entra na carteira do paciente."`.
- `programa`: `campo1` precisa ser `sadio` ou `monitorado` (senão `erro` "Preencha os campos da conduta."); `status = campo1`, `program = campo2`, `ai` = `"Equipe reclassificou para promoção: {campo2}"` ou `"Equipe direcionou para prevenção: {campo2}"`; texto `"Programa alterado para {campo2}. {orientacao}"`; aviso `"Reclassificação registrada na demonstração. No produto, o cartão e os totais do município mudam."`.
- `evolucao`: texto `"{campo1}: {orientacao}"`; aviso `"Evolução registrada na linha do tempo da demonstração."`. Não cria prescrição nem recomendação.

### Testes do app

`apps/atendimento/test/*.test.ts` rodam com `node --test` direto (Node 26 tira os tipos), no molde de `apps/gestao/test/site-publico.test.ts` (`// @ts-nocheck` na primeira linha e import com sufixo `.ts`). Por isso `sessao.ts`, `demo.ts` e `textos.ts` não importam nada do Next nem do React, e `demo.ts` importa o tipo `PapelClinico` com `import type`.

## File Change Summary

| Arquivo | Mudança |
|---|---|
| `services/api/src/auth/guard.ts` | exporta `PAPEIS_CLINICOS`; `parPapelPerfilValido` ganha o ramo `profissional` |
| `services/api/src/auth/validar.controller.ts` | perfil `profissional` passa pelo mesmo ramo de `admin`/`gestor` (conta na autenticação + coerência) |
| `services/api/src/auth/atendimento-senha.controller.ts` | novo: `PUT /atendimento/senha` |
| `services/api/src/auth/portas.ts` | `definirSenhaDefinitiva?` e `lerUsuario` ganham `prazoMs?: number` |
| `services/api/src/auth/autenticacao.ts` | `definirSenhaDefinitiva` com prazo opcional (10 s só pelo atendimento); `pedir` e `lerUsuario` com prazo opcional (5 s só pelo atendimento) |
| `services/api/src/auth/guard.ts` | também: `lerContaAutenticacao(sub, portas, prazoMs?)` repassa o prazo |
| `services/api/src/app.module.ts` | registra `AtendimentoSenhaController` |
| `services/api/test/atendimento-senha.test.ts` | novo: testes do endpoint e da coerência em validar |
| `apps/atendimento/tsconfig.json` | `"test"` em `exclude` |
| `apps/atendimento/app/layout.tsx` | importa `globals.css`, tira estilo inline |
| `apps/atendimento/app/globals.css` | novo: identidade visual do protótipo e telas de acesso |
| `apps/atendimento/app/textos.ts` | novo: frases das telas |
| `apps/atendimento/app/sessao.ts` | novo: storage da sessão e `decidirAcesso` |
| `apps/atendimento/app/credencial.ts` | novo: login, consulta, revogação, troca de senha |
| `apps/atendimento/app/page.tsx` | reescrito: homepage |
| `apps/atendimento/app/status.tsx` | removido |
| `apps/atendimento/app/entrar/page.tsx` | reescrito: login real |
| `apps/atendimento/app/entrar/primeira-senha/page.tsx` | novo |
| `apps/atendimento/app/estacao/page.tsx` | novo: guarda de sessão |
| `apps/atendimento/app/estacao/estacao-view.tsx` | novo: estação do protótipo |
| `apps/atendimento/app/estacao/demo.ts` | novo: dados fictícios e lógica pura |
| `apps/atendimento/test/sessao.test.ts` | novo |
| `apps/atendimento/test/credencial.test.ts` | novo: executa `credencial.ts` compilado com `fetch` e storage falsos |
| `apps/atendimento/test/estacao.test.ts` | novo |
| `apps/atendimento/test/telas.test.ts` | novo: varredura de fonte |
| `services/api/test/clientes-isolamento.test.ts` | linhas 1997–2010: `"PUT /atendimento/senha"` entra em `EXCECOES` (a cobertura é de `atendimento-senha.test.ts`), para a varredura de rotas da linha 2090 seguir verde |
| `apps/gestao/app/cadastros/profissionais/novo/page.tsx` | linha 124: a frase "Para definir a senha, abra /entrar/esqueci na gestão." vira "Entre na estação com o e-mail do cadastro e esta senha. No primeiro acesso, a estação pede uma senha nova." (a linha 123 já mostra `http://localhost:3012/entrar`) |
| `apps/gestao/test/clientes.test.ts` | linhas 119–122: o título vira "a tela da senha temporária do profissional aponta a estação e não manda para /entrar/esqueci"; a linha 121 vira `assert.ok(!profissionalNovo.includes("/entrar/esqueci"))`; a 122 procura "No primeiro acesso, a estação pede uma senha nova." |

Nenhum arquivo de `packages/`, `services/autenticacao` ou `apps/paciente` muda. Em `apps/gestao`, só a frase da linha 124 de `cadastros/profissionais/novo/page.tsx` e as asserções correspondentes em `test/clientes.test.ts:119-122`.

## Migrations & compatibilidade

Sem migration: `usuario.situacao` já aceita `ativo` e `convite_pendente` (`services/api/migrations/001_cadastro_acesso.sql:12`) e a auditoria usa colunas existentes (mesmos `insert` de `eu.ts:46-51` e `gestao-senha.controller.ts:92-96`).

Compatibilidade de contrato:
- `POST /v1/auth/validar`: o corpo de sucesso não muda. Muda só um caso: perfil `profissional` cuja conta na autenticação não tem papel clínico passa de 200 para 403 `sem_permissao`. Hoje só a gestão (`apps/gestao/app/cadastros/profissionais/credencial.ts:161`) chama esse endpoint e ela já recusa qualquer perfil fora de `admin`/`gestor`, então nenhum consumidor quebra. Perfil `profissional` agora faz uma chamada a mais à autenticação (`GET /v1/contas/:id`), como já fazem `admin` e `gestor`.
- `PUT /atendimento/senha` é rota nova.
- `PUT /gestao/senha` não muda: chama `definirSenhaDefinitiva` sem prazo, como hoje. O parâmetro novo é opcional, e as portas falsas dos testes existentes (`clientes-guard.test.ts:102`, `clientes-isolamento.test.ts:104`) continuam compatíveis.
- `enviar` não muda: criar, apagar e atualizar login e emitir senha temporária seguem sem prazo, como hoje.
- O prazo de `pedir` é opcional e só `PUT /atendimento/senha` o usa. As outras rotas não mudam. Os parâmetros novos de `lerUsuario` e `definirSenhaDefinitiva` são opcionais, e as portas falsas dos testes existentes continuam compatíveis.
- O app de atendimento troca a chave de storage só por acréscimo: `todasaude.atendimento.token` continua o mesmo nome; `todasaude.atendimento.usuario` é nova.

## Rollback

Reverter o merge da PR na `dev` (`git revert -m 1 <merge>`). Não há migration nem dado de formato novo a desfazer. Contas que trocaram a senha pelo endpoint novo ficam com senha definitiva e `situacao = 'ativo'`, que é um estado válido mesmo sem o código. Depois do revert, o atendimento volta ao `/entrar` antigo (`apps/atendimento/app/entrar/page.tsx:1-108` de `003d145`), que só mostra uma frase e não abre estação nenhuma. Profissional com senha temporária fica sem como trocá-la pelo atendimento até uma nova entrega. As linhas `trocar-senha-incerta` da auditoria ficam como histórico.

## Verificação pós-deploy

Spec sensível (categoria `dado`: o endpoint novo grava `usuario.situacao`, senha na autenticação e auditoria). Não há segundo humano, então esta verificação é bloqueante. No `dev`, depois de `./dev.sh sync`:

1. Na gestão (`http://localhost:3013`, `gestao`/`gestao`, perfil `admin`), cadastrar um profissional de teste com CBO de medicina (ex.: 225142), no cliente "Município de São Paulo" e numa das unidades dele, com os campos obrigatórios da ficha preenchidos com dados fictícios (nome inventado, CPF e CNS de teste, e-mail em `example.com`), e anotar a senha temporária mostrada uma vez. Conferir na tela o endereço da estação e a frase do primeiro acesso, sem `/entrar/esqueci`. O login é o e-mail do cadastro.
   Se a senha temporária se perder antes do primeiro acesso, reemitir pela API (sem tela na gestão): `POST localhost:4010/profissionais/<profissional.id>/senha-temporaria` com o token da gestão em variável, obtido e encerrado como no passo 9 (rota em `services/api/src/profissionais/profissionais.controller.ts:169`; só vale para `convite_pendente`, `profissionais.service.ts:366-367`). O botão na ficha fica para o #40.
2. `select u.situacao, u.perfil from usuario u join profissional p on p.usuario_id = u.id where u.email = '<email de teste>'` → `convite_pendente | profissional`.
3. Em `http://localhost:3012/entrar`, entrar com a temporária → cai em `/entrar/primeira-senha`. Abrir `/estacao` na mesma aba → volta para `/entrar/primeira-senha`.
4. Tentar a temporária como senha nova → "A senha nova precisa ser diferente da temporária.". Definir uma senha nova válida → "Senha atualizada. Entre de novo com ela.".
5. A query do passo 2 → `ativo | profissional`. `select acao, campo, valor_anterior, valor_novo from auditoria where autor_id = '<usuario.id>' order by quando` → uma linha `editar | situacao | convite_pendente | ativo` e uma `trocar-senha`.
6. Entrar com a senha nova → `/estacao`, cabeçalho com o nome do profissional, "Medicina" e a faixa de demonstração. Trocar o ofício e ver os alertas mudarem; buscar "708.1104" e ver só Carlos; registrar um "Exame ou vacina" e vê-lo em "Pendências"; digitar uma orientação, trocar de paciente e ver o formulário vazio; selecionar Carlos (Monitorado), escolher "Reclassificar programa", preencher a linha de cuidado e a orientação sem mexer na classificação, salvar e ver o selo virar "Perfil sadio" e a etiqueta da fila virar "Promoção"; salvar uma prescrição e vê-la no topo da linha do tempo; trocar de aba por mais de 60 s, voltar e ver a prescrição ainda lá; recarregar e ver que ela sumiu.
7. No console do navegador, copiar o valor de `sessionStorage.getItem("todasaude.atendimento.token")` e, no shell, guardá-lo sem eco (`read -rs PT`). Clicar "Sair" → volta para `/` e o storage fica vazio. `curl -s -o /dev/null -w '%{http_code}' localhost:4020/v1/sessoes/atual -H "authorization: Bearer $PT"` → `401`. Se não der 401, encerrar com `curl -X DELETE localhost:4020/v1/sessoes/atual -H "authorization: Bearer $PT"` antes de seguir, e reprovar o passo. No fim, `unset PT`.
7b. Entrar de novo, guardar o token como no passo 7 e encerrá-lo pelo shell (`curl -X DELETE localhost:4020/v1/sessoes/atual -H "authorization: Bearer $PT"`, depois `unset PT`). Abrir `/`, clicar "Entrar" → "Sua sessão terminou. Entre de novo." e o storage fica vazio.
8. Entrar em `http://localhost:3012/entrar` com `gestao`/`gestao` → "Esta entrada é só para profissionais ativos da equipe." e o `sessionStorage` vazio.
9. A inativação ainda não tem tela na gestão. Ler o token da gestão para uma variável sem exibi-lo (`TK=$(curl -s -X POST localhost:4020/v1/sessoes -H 'content-type: application/json' -d '{"login":"gestao","senha":"gestao"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')`) e chamar `curl -X POST localhost:4010/gestao/usuarios/<usuario.id>/inativar -H "authorization: Bearer $TK" -H 'content-type: application/json' -d '{"motivo":"teste do #104"}'` (rota em `services/api/src/usuarios/usuarios.controller.ts:60`; motivo de 1 a 500 caracteres, `usuarios.service.ts:480-483`). Antes da chamada, deixe uma aba com `/estacao` aberta. Depois, tentar entrar em outra aba → "Esta conta está inativa.". Esperar mais de 60 s desde a última consulta e voltar à aba aberta, ou recarregá-la → vai para `/entrar?motivo=inativa`. No fim, encerrar a sessão da gestão: `curl -X DELETE localhost:4020/v1/sessoes/atual -H "authorization: Bearer $TK"` e `unset TK`.

Token, senha temporária, senha nova e dados pessoais da ficha não entram em print, log, card nem descrição da PR, mesmo fictícios. A evidência registra só o resultado de cada passo (status, texto da tela, linhas das queries).

## Plano de testes

API — `services/api/test/atendimento-senha.test.ts`, no molde de `services/api/test/clientes-guard.test.ts` (build com `tsc` para pasta temporária, importação do controller compilado, banco descartável com `abrirBancoDescartavel`, portas falsas com `criarPortas`). Comando: `node --test services/api/test/atendimento-senha.test.ts services/api/test/clientes-guard.test.ts services/api/test/clientes-isolamento.test.ts` na raiz, com o Postgres do compose.
- CA3 "troca com sucesso em convite_pendente": profissional `convite_pendente`, conta `papeis: ["medicina"]`, `senhaTemporaria: true` → 200; `definirSenhaDefinitiva` chamada uma vez com `(sub, senhaNova)`; `usuario.situacao = 'ativo'`; auditoria `editar/situacao` e `trocar-senha` gravadas.
- CA3 "troca com sucesso em ativo": `situacao = 'ativo'` → 200; situação segue `ativo`; sem auditoria de situação; com `trocar-senha`.
- CA3 "senha repetida": lança `ErroHttp(400, "A senha nova precisa ser diferente da temporária.")` → 400 com essa mensagem; `situacao` não muda.
- CA3 "recusas": sem token → 401; token desconhecido → 401; conta `papeis: ["cidadao"]` → 403 "Sem permissão."; conta `papeis: ["gestao"]` com usuário admin → 403 "Sem permissão."; conta `["enfermagem"]` com `usuario.perfil = 'paciente'` → 403 "Sem permissão."; `situacao = 'bloqueado'` → 403 "Esta conta está inativa."; `senhaTemporaria: false` → 403 "A senha desta conta já foi trocada."; `senhaNova` com 7 e com 129 caracteres → 400. Em todos, `definirSenhaDefinitiva` não é chamada.
- CA3 "concorrência": `definirSenhaDefinitiva` falsa que espera uma promessa liberada pelo teste; dois `trocar()` simultâneos para a mesma conta → um 200 e um 409 "Esta conta está sendo atualizada. Tente de novo em instantes."; `definirSenhaDefinitiva` chamada uma vez só.
- CA3 "envio em sequência": `lerUsuario` devolve `senhaTemporaria: true` na primeira leitura e `false` na segunda (a releitura depois do lock) → 403 "A senha desta conta já foi trocada.", `definirSenhaDefinitiva` não chamada, `situacao` não muda.
- CA3 "erro na releitura": `lerUsuario` responde na primeira chamada e lança `ErroHttp(502)` na segunda → 409 "Não foi possível salvar agora. Tente de novo em instantes.", `situacao` não muda, nenhuma auditoria, `definirSenhaDefinitiva` não chamada, e uma consulta seguinte no mesmo `pool` funciona (a conexão foi liberada).
- CA3 "resultado incerto": `definirSenhaDefinitiva` lança `ErroHttp(502)` → 502, `situacao` continua `convite_pendente`, uma linha de auditoria `trocar-senha-incerta` e nenhuma `editar/situacao` nem `trocar-senha`.
- CA3 "commit falha": `pool.connect` embrulhado para que `commit` lance → 502 "Não foi possível atualizar a senha.", `definirSenhaDefinitiva` chamada uma vez, `release` chamado com `true`, e, lidas por outra conexão, a auditoria `trocar-senha-incerta` gravada e `situacao` em `convite_pendente`. Nenhum 500.
- CA3 "banco falha antes da troca": `pool.connect` que lança → 409 "Não foi possível salvar agora. Tente de novo em instantes.", `definirSenhaDefinitiva` não chamada, nenhuma auditoria.
- CA3 "teto de trocas": três `trocar()` de contas diferentes presos em `definirSenhaDefinitiva` e um quarto → o quarto recebe 409 "Muitas trocas de senha ao mesmo tempo. Tente de novo em instantes." sem chamar `pool.connect` (contador de chamadas no `pool` embrulhado); liberados os três, um quinto passa.
- CA3 "falha na auditoria trocar-senha": `insert` de auditoria falhando (mesma técnica do teste da linha 501 de `clientes-guard.test.ts`) → 200 e log com `conta_id`.
- CA4: `ValidarController` com perfil `profissional` e conta `papeis: ["cidadao"]` → 403 `sem_permissao`; com `["odontologia"]` → 200 `perfil: "profissional"`. A suíte `clientes-isolamento.test.ts` segue verde: o caso da linha 1802 e a varredura de rotas (linhas 1995–2100), com `PUT /atendimento/senha` em `EXCECOES`. `atendimento-senha.test.ts` afirma que `app.module.ts` registra `AtendimentoSenhaController` e que o controller tem `@Put("atendimento/senha")`, porque `EXCECOES` não acusa rota sumida.
- Timeout: varredura de fonte, no mesmo arquivo de teste. O trecho de `services/api/src/auth/autenticacao.ts` entre `async definirSenhaDefinitiva(` e `async lerAcoesRequeridas(` contém `AbortSignal.timeout(prazoMs)`, `atendimento-senha.controller.ts` chama `definirSenhaDefinitiva(` com `10_000`, e `gestao-senha.controller.ts` chama sem terceiro argumento. O corpo de `async function pedir` contém `AbortSignal.timeout(prazoMs)`, e `atendimento-senha.controller.ts` chama `lerContaAutenticacao(` com `5_000` duas vezes. O corpo de `async function enviar` não contém `AbortSignal`. Não se exige teste com servidor lento. Além da varredura, um teste importa `portasDaAutenticacao` do build temporário e troca `globalThis.fetch` por um falso: (1) `fetch` rejeita com `TimeoutError` → `lerUsuario(sub, 5_000)` lança `ErroHttp` 502 e `verificarToken` devolve `null`; (2) resposta 200 cujo `json()` rejeita → `lerUsuario` lança `ErroHttp` 502; (3) `definirSenhaDefinitiva(id, senha, 10_000)` passa `signal` e converte o abort em `ErroHttp` 502; sem o terceiro argumento, não passa `signal`; (4) `lerUsuario(sub)` sem prazo não passa `signal`.

App — `node --test apps/atendimento/test/sessao.test.ts apps/atendimento/test/credencial.test.ts apps/atendimento/test/estacao.test.ts apps/atendimento/test/telas.test.ts apps/gestao/test/clientes.test.ts` na raiz:
- `sessao.test.ts` (CA2, CA3, CA5): `decidirPorValidar` e `decidirAcesso` em cada regra 1–8 (papel `gestao` → recusar/perfil; validar 401 → recusar/perfil; 403 `conta_inativa` → recusar/inativa; 403 `sem_permissao` → recusar/perfil; `decidirPorValidar` devolve `null` no caso feliz sem `UPDATE_PASSWORD`; 502 → indisponivel; perfil `admin` → recusar; `bloqueado` → recusar; `UPDATE_PASSWORD` com `convite_pendente` → primeira-senha sem olhar `eu`; `eu` nulo → indisponivel; `eu` 503 → indisponivel; `eu` 401 → indisponivel; `eu` 403 → recusar/perfil; `eu` `convite_pendente` sem `UPDATE_PASSWORD` → recusar; `eu.papel` `gestao` → recusar; caso feliz → estacao). `oficioInicial` nos quatro papéis e em valor estranho. `esquecerSessao("a")` com `"b"` guardado não remove nada. `estadoGuardado`: `(null, null)` → nenhuma; `("t", null)` → orfa; `("t", { papel: "gestao", … })` → orfa; `("t", usuário medicina)` → ok.
- `credencial.test.ts` (CA2, CA3, CA5), no molde de `apps/gestao/test/clientes.test.ts:203-283`: compila `app/sessao.ts` e `app/credencial.ts` com `apps/atendimento/node_modules/typescript/bin/tsc --module commonjs --target es2022 --moduleResolution node --skipLibCheck --outDir <tmp>`, importa os `.js` e troca `globalThis.fetch` e `globalThis.sessionStorage` por falsos que registram as chamadas. Casos: `revogar` com falha e depois 200 → `true` em duas chamadas; duas falhas → `false`; 401 → `true` sem nova tentativa. `consultarAcesso` com validar 401 e autenticação 401 → recusar; autenticação 503 → indisponivel; autenticação 200 e segundo validar 401 → recusar no contexto `login` e indisponivel no contexto `sessao`; validar 200 sem `UPDATE_PASSWORD` → chama `/eu`; validar 200 e `/eu` 401 no contexto `sessao` → indisponivel, nenhum `DELETE`, storage mantido; com `UPDATE_PASSWORD` → não chama `/eu`. `entrarComSenha` recusado → `DELETE` chamado e storage vazio; aceito → as duas chaves gravadas; aceito com outro token já guardado → `DELETE` com o token anterior, e o storage já tem o token novo no momento desse `DELETE`. `trocarPrimeiraSenha`: 200 → storage vazio, `ok`; 400 e 409 → `erro`, storage mantido, nenhum `DELETE`; 403 → `encerrada`, `DELETE` e storage vazio; 502 e erro de rede → `incerto`, `DELETE` e storage vazio; 401 com autenticação 401 → `sessaoTerminou`, storage vazio; 401 com autenticação 200 → `erro`, storage mantido, nenhum `DELETE`. Cada `fetch` recebeu `signal`.
- `estacao.test.ts` (CA5): `PACIENTES_DEMO` tem os 4 ids na ordem e os nomes do protótipo; `filtrarFila` acha "Helena" por "helena", Carlos por "708.1104" e por "7081104", Carlos por "jardim", Carlos por "Esperanca" (sem acento), e devolve vazio para "zzz"; `copilot.medico`, `.enfermeiro` e `.assistente_social` diferentes para cada paciente; `CAMPOS_CONDUTA.recomendacao` e `.programa` têm o primeiro valor de opção definido ("Exame" e `"sadio"`); `aplicarConduta` em cada tipo (prescrição no topo de `prescricoes`, recomendação com `status "Pendente"`, programa troca `status`/`program`, evolução não mexe em `prescricoes` nem `recomendacoes`), autor = `"Ana Souza (Apoio)"` com nome e rótulo, só o nome sem rótulo e, sem nome, o genérico de `AUTORIA`; orientação vazia → erro; entrada não mutada (comparar com `structuredClone` anterior).
- `telas.test.ts` (CA1, CA2, CA5): varredura de fonte: `app/estacao/demo.ts` e `app/estacao/estacao-view.tsx` não contêm `fetch(`, `localStorage`, `sessionStorage`, `indexedDB` nem `credencial`, e não casam com `/^import (?!type\b)[^;]*from "[./]*sessao/m` (só `import type` de `sessao`); `app/sessao.ts` não tem nenhuma linha começando por `import `; `app/estacao/page.tsx` contém `addEventListener("visibilitychange"`, `removeEventListener("visibilitychange"` e `60_000`; nenhum arquivo em `apps/atendimento/app/` contém `esqueci-senha`; `app/page.tsx` contém `home.entrar` e `home.abrir` e não contém `revogar` nem `esquecerSessao`; `textos.ts` contém as frases exatas dos CAs ("Estação de Atendimento da UBS", "Esta entrada é só para profissionais ativos da equipe.", "Senha atualizada. Entre de novo com ela.", "Modo demonstração clínica"); `credencial.ts` contém `/v1/sessoes/atual` com `method: "DELETE"` e cada `fetch` com `AbortSignal.timeout`.

Typecheck, depois de `pnpm install` na raiz do worktree: `pnpm --filter @todasaude/api exec tsc -p tsconfig.json --noEmit` e `pnpm --filter @todasaude/atendimento exec tsc --noEmit` passam. Para isso, `apps/atendimento/tsconfig.json` ganha `"test"` em `exclude`, como `apps/gestao/tsconfig.json:37-40`. O workspace não tem CI.

QA como usuário: os passos 3–9 de "Verificação pós-deploy", no `dev`.

## Pareceres do painel

Rodada 1: `spec-feature-72f19e63cf20-20261224T164348`, `--sensivel sim`. Os três papéis com parecer `ok`, todos com executor `claude` (`claude-opus-5-6`).

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. "Fale com a gestão" não resolve para quem já trocou a senha | média | **Aplicado.** O texto de `entrar.esqueci` foi reescrito. A limitação até o #40 está em CA2 e em Technical Decisions, conferida em `profissionais.service.ts:366-367` |
| produto | 2. A gestão manda o profissional para `/entrar/esqueci` | média | **Aplicado.** A frase de `apps/gestao/app/cadastros/profissionais/novo/page.tsx:124` e a asserção de `apps/gestao/test/clientes.test.ts:122` mudam |
| produto | 3. A regra 2 de `decidirAcesso` contradiz a mensagem do CA2 | média | **Aplicado.** 403 com `erro: "conta_inativa"` vira motivo `inativa`, e os outros 403 viram `perfil`. Há teste para isso |
| produto | 4. A demonstração não abre no `dev` sem preparo | média | **Aplicado em parte.** O roteiro de cadastro vai na PR (Technical Decisions). Semente no `dev.sh` descartada: fora do escopo |
| produto | 5. Jargão "#33" na faixa | baixa | **Aplicado.** O texto passou a ser "O prontuário real ainda não está disponível nesta versão." |
| produto | 6. Prescrições e pendências sem leitor na tela | baixa | **Aplicado.** O painel do paciente ganha "Prescrições" e "Pendências" |
| produto | 7. Linhas citadas de `validar.controller.ts` erradas | baixa | **Aplicado.** Agora `79-115`, `93` e `100`, e as outras citações foram reconferidas (`paciente/entrar` 69–124, `gestao/primeira-senha` 49–57) |
| arquiteto | 1. Queda da autenticação vira 401 e o app trata como recusa | média | **Aplicado** pelo lado do app: um 401 é conferido em `GET /v1/sessoes/atual`. Diverge de seguranca-5, que propõe mudar `verificarToken`. A spec segue o arquiteto e registra a limitação (Technical Decisions) |
| arquiteto | 2. `sessao.ts` não carrega em `node --test` | média | **Aplicado.** `sessao.ts` não importa nada: devolve `motivo` e as telas o traduzem. `demo.ts` só usa `import type`. Há varredura no teste |
| arquiteto | 3. Troca incerta apaga o token sem revogar | média | **Aplicado.** O ramo `incerto` chama `revogar` antes de `esquecerSessao` |
| arquiteto | 4. Transação aberta durante chamada HTTP | média | **Aplicado em parte.** `for update nowait` com 409, e o lock fica limitado a 15 s pelos timeouts (rodada 2). A inversão da ordem foi descartada porque contraria a decisão do despacho |
| arquiteto | 5. Timeout do app igual ao da API | baixa | **Aplicado.** O `PUT` do app vai a 45 s (a rodada 2 pôs 5 s em `pedir`, porque a releitura roda com o lock; a rodada 4 somou as esperas do pool) |
| arquiteto | 6. Regras de import da estação contraditórias | baixa | **Aplicado.** Só `import type` de `sessao`, com teste por regex |
| arquiteto | 7. Rollback cita caminho inexistente | baixa | **Aplicado.** O texto foi corrigido |
| seguranca | 1. Corrida permite segunda troca | média | **Aplicado.** `nowait` + releitura da conta depois do lock. Testes de concorrência e de envio em sequência |
| seguranca | 2. Transação pode esgotar o pool | média | **Aplicado.** `for update nowait` → 409. Cada conta prende no máximo uma conexão |
| seguranca | 3. Falha ao revogar é engolida | média | **Aplicado.** `revogar` devolve `boolean` e tenta duas vezes. "Sair" avisa em `/?saida=pendente` |
| seguranca | 4. Troca incerta sem auditoria | média | **Aplicado.** `logger.warn` com `conta_id` e auditoria `trocar-senha-incerta`, com teste |
| seguranca | 5. Autenticação fora do ar tratada como recusa | baixa | **Aplicado** pela via do arquiteto-1 (no app). A mudança em `verificarToken` foi descartada e registrada |
| seguranca | 6. Linhas citadas erradas | baixa | **Aplicado** (mesmo que produto-7) |

Divergências registradas pelo painel: em `produto-1`, o arquiteto aparece a favor e contra ao mesmo tempo. O achado foi aplicado e ninguém ficou contrariado. Em `arquiteto-1`, seguranca contestou o caminho: ela prefere mudar `verificarToken`. A spec seguiu o arquiteto e registrou a alternativa. Nenhum achado de severidade `alta`.

Rodada 2: `spec-feature-2375d741d56f-20261224T164831`, `--sensivel sim`. Os três papéis com parecer `ok`, executor `claude` (`claude-opus-5-6`), sem divergências.

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. O texto de `/entrar` promete reemissão que a gestão não oferece na tela | média | **Aplicado**, saída (b): o texto passou a ser "A recuperação ainda não está disponível nesta versão.". A lacuna fica com o #40 (Technical Decisions) |
| produto | 2. O passo 9 da verificação não tem tela | média | **Aplicado.** O passo 9 usa `POST /gestao/usuarios/:id/inativar` com motivo |
| produto | 3. Ninguém diz que o login é o e-mail | média | **Aplicado.** O campo virou "E-mail", com dica. A frase da gestão diz o login. O passo 1 foi corrigido |
| produto | 4. O CA1 cita a §2.1 inteira | baixa | **Aplicado.** O CA1 aponta `home.lead` e diz por que a última frase sai |
| arquiteto | 1. A releitura com lock não tem timeout | média | **Aplicado.** `pedir` ganha 5 s. Erro na releitura faz rollback sem auditoria incerta. O prazo total está declarado (revisto na rodada 4: 40 s, lock ≤ 15 s, app 45 s). Há teste de erro na releitura |
| arquiteto | 2. A linha 121 do teste da gestão quebraria | média | **Aplicado.** As linhas 119–122 mudam |
| arquiteto | 3. O 409 pode acusar troca inexistente | baixa | **Aplicado.** A mensagem ficou neutra |
| seguranca | 1. A releitura com lock não tem timeout | média | **Aplicado** (mesmo que arquiteto-1), com a varredura de `AbortSignal.timeout(5_000)` em `pedir` |
| seguranca | 2. Sessões antigas podem sobreviver à troca incerta | baixa | **Aplicado.** O risco residual está registrado em Technical Decisions e como pendência no cofre. A correção é na autenticação, fora deste card, antes do #33 |


Rodada 3: `spec-feature-9554020cc39e-20261224T165054`, `--sensivel sim`. Os três papéis com parecer `ok`, executor `claude` (`claude-opus-5-6`).

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. A spec nega a recuperação que existe no `dev` | média | **Aplicado.** CA2 e Technical Decisions citam a redefinição direta do `dev` e dizem por que não apontar para ela |
| produto | 2. Serviço social sem CBO; o apoio vira "Serviço social" | média | **Aplicado.** A autoria leva o papel real (`"Ana Souza (Apoio)"`). A lacuna de CBO está registrada como limitação conhecida |
| produto | 3. O roteiro omite o cliente | baixa | **Aplicado.** Cliente e unidade foram medidos no `dev` (premissa nova). O passo 1 nomeia o cliente e o CBO |
| produto | 4. Sessão perdida cai no login sem explicação | baixa | **Aplicado.** `/entrar?motivo=sessao|inativa` mostra o motivo |
| arquiteto | 1. A rota nova quebra a varredura de rotas | média | **Aplicado.** `PUT /atendimento/senha` entra em `EXCECOES` de `clientes-isolamento.test.ts` |
| arquiteto | 2. 401 da API com sessão viva revoga sessão boa | média | **Aplicado.** Com a autenticação em 200, `validar` é repetido. 401 de novo vira recusa no login e `indisponivel` na sessão |
| arquiteto | 3. Uma conexão por conta não protege o pool | média | **Aplicado.** O teto de 3 trocas simultâneas por processo responde 409 neutro, com teste |
| arquiteto | 4. Falha no commit sem tratamento | baixa | **Aplicado.** Vira resultado incerto (warn, auditoria, 502), com teste |
| arquiteto | 5. A conexão da auditoria incerta não estava definida | baixa | **Aplicado.** A auditoria roda depois do `release`, em `this.pool` |
| seguranca | 1. Falha no commit sem auditoria | média | **Aplicado** (mesmo que arquiteto-4). A divergência que o painel registrou nesse achado é a mesma posição repetida pelos três papéis, sem contestação de mérito |
| seguranca | 2. A redefinição direta do `dev` contorna a primeira senha | média | **Aplicado.** Está registrada como risco residual, com a condição de `RECUPERACAO_DIRETA` desligada. A recusa de papéis clínicos em `redefinirPeloLogin` já está no #40 |
| seguranca | 3. Revogação não confirmada ignorada fora do Sair | baixa | **Aplicado.** `revogacaoPendente` no login e na troca, e `&saida=pendente` nos redirecionamentos de recusa |
| seguranca | 4. Inativar não derruba a sessão Bearer | baixa | **Aplicado.** A estação reconsulta no foco (no máximo a cada 60 s). A limitação está registrada e o passo 9 cobre a aba aberta |


Rodada 4: `spec-feature-2a5a49acb9a1-20261224T165343`, `--sensivel sim`. Os três papéis com parecer `ok`, executor `claude` (`claude-opus-5-6`), sem divergências.

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. A reconsulta no foco não está no desenho e pode apagar a demonstração | média | **Aplicado.** A reconsulta roda em segundo plano, sem desmontar a view. Falha de rede vira aviso. Há varredura em `telas.test.ts` e passo na verificação |
| produto | 2. Qualquer ofício prescreve com nome real, sem ressalva | média | **Aplicado.** Ressalva no formulário (`estacao.condutaRessalva`) e decisão ligada ao #33 |
| produto | 3. A frase do teto de trocas é falsa | baixa | **Aplicado.** A frase agora é própria e o caso está no CA3 |
| produto | 4. O histórico do painel pesa na spec | baixa | **Não aplicado.** O passo `especificar` exige a seção `## Pareceres do painel` no `spec.md`, com papel, executor, veredito e destino de cada achado. As tabelas ficam |
| arquiteto | 1. A reconsulta no foco não está no desenho nem nos testes | média | **Aplicado** (mesmo que produto-1), com limpeza do listener, trava de concorrência e intervalo de 60 s |
| arquiteto | 2. O prazo ignora a espera do pool | média | **Aplicado.** O pior caso passou a 40 s e o app espera 45 s |
| arquiteto | 3. Erro no commit sem rollback nem descarte da conexão | baixa | **Aplicado.** `rollback` + `release(true)`. No teste, a leitura vem por outra conexão |
| arquiteto | 4. Erro de banco antes da troca vira 500 | baixa | **Aplicado.** Vira 409 "Não foi possível salvar agora.", sem revogar. Há teste |
| arquiteto | 5. O resumo de arquivos omite `pedir` | baixa | **Aplicado** |
| seguranca | 1. A reemissão da temporária não respeita o lock | média | **Aplicado como risco registrado.** Pré-requisito do #33, item (c), com a correção descrita. Mexer em `profissionais.service.ts` fica fora do card |
| seguranca | 2. Login sem limite de tentativas | baixa | **Aplicado como risco registrado.** Item (d) |
| seguranca | 3. Token em `sessionStorage` sem CSP | baixa | **Aplicado como risco registrado.** Item (e) |


Rodada 5: `spec-feature-120db81e2905-20261224T165556`, `--sensivel sim`. Os três papéis com parecer `ok`, executor `claude` (`claude-opus-5-6`).

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. Quem perde a temporária antes do primeiro acesso fica sem caminho | média | **Aplicado.** A reemissão pela API entra no roteiro (passo 1). O botão na ficha fica para o #40. O painel registrou divergência (arquiteto e seguranca contra, seguranca também a favor), mas a mudança é só de roteiro e não mexe em código |
| produto | 2. O passo 9 pode falhar antes dos 60 s | baixa | **Aplicado.** O passo agora manda esperar mais de 60 s ou recarregar |
| produto | 3. O teto de três trocas é proteção demais | baixa | **Não aplicado. Divergência:** o arquiteto (rodada 3, achado 3) pediu o teto para proteger o pool compartilhado. O produto o acha excessivo. Fica o teto, porque o custo é um contador e um teste, e ele evita que um travamento da autenticação derrube a API inteira |
| arquiteto | 1. Os tetos ignoram consulta SQL travada | baixa | **Aplicado.** `set local statement_timeout = '5s'` na transação. A premissa de banco que responde está declarada para o que roda fora dela |
| arquiteto | 2. Inativação e edição de ficha esperam o lock | baixa | **Aplicado.** A afirmação foi corrigida e o efeito está registrado |
| arquiteto | 3. O cabeçalho pode mostrar um papel antigo | baixa | **Aplicado.** A view recebe o papel da decisão e regrava a sessão guardada |
| arquiteto | 4. O CA3 promete `situacao` igual mesmo com commit ambíguo | baixa | **Aplicado.** A ressalva está no CA3 |
| seguranca | 1. O bloqueio por senha temporária e situação só existe no navegador | média | **Aplicado como pré-requisito (g)** do #33. A spec diz que `decidirAcesso` é só navegação |
| seguranca | 2. A edição de ficha segura o lock sem timeout e pode restaurar o hash | baixa | **Aplicado.** `enviar` ganha 10 s (com varredura). O item (c) cita `atualizarConta` e a correção na autenticação |
| seguranca | 3. A verificação expõe tokens | baixa | **Aplicado.** O token fica em variável, com `DELETE` e `unset` no fim, e há regra de não pôr segredos em evidência |


Rodada 6: `spec-feature-802600c5aa48-20261224T165805`, `--sensivel sim`. Os três papéis com parecer `ok`, executor `claude` (`claude-opus-5-6`), sem divergências.

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. Conta inativada durante a primeira senha fica no formulário | baixa | **Aplicado.** O 403 vira `encerrada`: revoga, esquece a sessão e mostra a mensagem com link |
| produto | 2. Dentista começa em "Médico de família" sem aviso | baixa | **Aplicado.** `estacao.odontologiaAviso` junto do seletor. A autoria já mostra "(Odontologia)" |
| produto | 3. A validade de 90 dias não é informada | baixa | **Aplicado.** A ressalva do formulário cita a validade fixa, e a lista mostra "validade: 90 dias" |
| arquiteto | 1. O timeout em `enviar` cria conta órfã | média | **Aplicado.** O prazo virou opcional e só `atualizarLogin` o usa (10 s). Criar, apagar e emitir temporária ficam como hoje. A linha da rodada 5 sobre `enviar` fica superada por esta |
| arquiteto | 2. O timeout na edição pode divergir login e ficha | baixa | **Aplicado.** `logger.warn` no timeout. A recuperação (salvar de novo) está em Migrations & compatibilidade |
| arquiteto | 3. As chamadas de `consultarAcesso` não têm `contexto` | baixa | **Aplicado.** O terceiro argumento está escrito em cada chamada |
| seguranca | 1. O timeout novo cria conta órfã ou troca papel sem registro | média | **Aplicado** (mesmo que arquiteto-1 e -2) |
| seguranca | 2. O passo 7 cola o token no shell | baixa | **Aplicado.** `read -rs PT`, `unset` e encerramento se não der 401. O passo 1 usa o procedimento do passo 9 |


Rodada 7: `spec-feature-3b54b402f7f0-20261224T165944`, `--sensivel sim`. Os três papéis com parecer `ok`, executor `claude` (`claude-opus-5-6`).

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. Sessão vencida em `/entrar` diz que a pessoa não é profissional | média | **Aplicado.** Ao abrir, `/entrar` usa `sessaoTerminou`/`erroInativa`. Há caso no CA2 e passo 7b. O painel registrou o arquiteto contra, mas o achado arquiteto-1 da mesma rodada pede correção vizinha, e as duas foram aplicadas juntas |
| produto | 2. "Sair" fica até 20 s sem retorno | baixa | **Aplicado.** "Saindo…" aparece na hora, com o caso no CA5 |
| arquiteto | 1. Token sem registro de usuário é tratado como conta errada | baixa | **Aplicado.** `estadoGuardado` com o estado `orfa`, com teste |
| arquiteto | 2. O timeout na leitura do corpo de `enviar` perde o aviso | baixa | **Aplicado.** Com prazo, `fetch` e corpo ficam no mesmo `try` |
| seguranca | 1. O timeout em `definirSenhaDefinitiva` tira a auditoria da gestão | média | **Aplicado.** O prazo virou parâmetro opcional, passado só pelo atendimento. `PUT /gestao/senha` fica como hoje, com varredura |


Rodada 8: `spec-feature-73bfaf9bbca5-20261224T170137`, `--sensivel sim`. Os três papéis com parecer `ok`, executor `claude` (`claude-opus-5-6`), sem divergências.

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. Conta de apoio abre em "Serviço social" sem aviso | baixa | **Aplicado.** `estacao.oficioAviso` vale para apoio e odontologia |
| produto | 2. Dois caminhos da primeira senha descartam o aviso de saída pendente | baixa | **Aplicado** em `incerto` e em "Voltar ao login" |
| produto | 3. A tela da temporária não mostra o login | baixa | **Aplicado.** "Login: {email}" na tela de cadastro, com asserção |
| arquiteto | 1. `credencial.ts` só tem varredura de fonte | média | **Aplicado.** `credencial.test.ts` executa o código compilado com `fetch` e storage falsos |
| arquiteto | 2. A reconsulta concorre com o "Sair" | baixa | **Aplicado.** `saindoRef` descarta a decisão, e `/entrar` confere se o token ainda é o mesmo |
| arquiteto | 3. O timeout de `pedir` na leitura do corpo escapa do catch | baixa | **Aplicado.** `resposta.json()` em `try` próprio |
| seguranca | 1. O prazo em `atualizarLogin` solta o lock com o PATCH em curso | baixa | **Aplicado de outro jeito:** o prazo em `enviar` foi retirado (o que as rodadas 5 e 6 tinham posto). A corrida com a troca confirmada está no item (c), e prazo ali só depois de `atualizarConta` gravar só os três campos |


Rodada 9: `spec-feature-47a5ddaf578e-20261224T170327`, `--sensivel sim`. Os três papéis com parecer `ok`, executor `claude` (`claude-opus-5-6`).

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. A homepage recebe ordens opostas para a sessão órfã | média | **Aplicado.** A exceção está explícita: a homepage só mostra "Entrar". O painel registrou o arquiteto contra, sem achado próprio sobre isso. A mudança só tira uma contradição |
| produto | 2. Quem esquece a senha não recebe próximo passo | baixa | **Aplicado.** "Avise quem opera o sistema." |
| produto | 3. A linha "Login" da gestão está inconsistente | baixa | **Aplicado.** `valor.email`, e os três trechos foram corrigidos |
| arquiteto | 1. Falha da autenticação antes do envio vira troca incerta | baixa | **Aplicado.** Leitura e releitura com 5xx viram 409 e mantêm a sessão. O 502 fica só para depois do envio. O teste foi ajustado |
| arquiteto | 2. O prazo solta o lock com a troca em curso | baixa | **Aplicado.** O prazo foi mantido, o risco está no item (c) e o CA3 tem ressalva |
| seguranca | 1. A gravação tardia pode desfazer papel, e-mail ou senha | média | **Aplicado** (mesmo que arquiteto-2). O painel marcou divergência (arquiteto contra), mas os dois pedem o mesmo: manter o prazo e registrar o risco |
| seguranca | 2. A senha temporária não tem validade | baixa | **Aplicado como pré-requisito (h)** do #33 |


Rodada 10: `spec-feature-f48728ebae24-20261224T170522`, `--sensivel sim`. Os três papéis com parecer `ok`, executor `claude` (`claude-opus-5-6`).

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. O rascunho da conduta vai para o paciente errado e o select engana | média | **Aplicado.** O formulário é limpo ao trocar de paciente ou de tipo, e o select começa no primeiro valor. Há teste e passo na verificação |
| produto | 2. Tipo sanguíneo e critério do alerta ficam de fora sem registro | baixa | **Aplicado.** O tipo sanguíneo entra no cabeçalho. O resto da §2 fora da tela do protótipo está registrado para o #33 |
| arquiteto | 1. O 401 de `/eu` revoga sessão boa | média | **Aplicado.** `/eu` 401 vira `indisponivel` e só o 403 recusa. Há teste nas duas suítes. O painel marcou divergência confusa (os três dos dois lados), sem posição contrária de mérito |
| arquiteto | 2. O 401 da troca é tratado como incerto | baixa | **Aplicado.** O 401 é conferido na autenticação: `sessaoTerminou` ou erro mantendo a sessão. Há teste |
| seguranca | 1. Os pré-requisitos do #33 não aparecem no #33 | média | **Aplicado em parte.** A spec publicada no #104 cita o #33 (referência cruzada) e manda converter (a)–(h) em critérios na promoção dele. Comentar no #33 não cabe a este card |
| seguranca | 2. O roteiro de QA não exige dados sintéticos | baixa | **Aplicado.** Dados fictícios no passo 1, e a proibição cobre dados da ficha |
| seguranca | 3. Autenticação lenta no começo da troca vira incerto | baixa | **Aplicado** (mesmo que arquiteto-2) |


Rodada 11: `spec-feature-e0fd0f60a54f-20261224T170657`, `--sensivel sim`. Os três papéis com parecer `ok`, executor `claude` (`claude-opus-5-6`), sem divergências registradas pelo painel. Todos os achados são baixos.

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. Com a API fora do ar, `/entrar` fica mudo e um login novo deixa o token antigo vivo | baixa | **Aplicado.** Aviso com "Tentar novamente". O login novo revoga o token anterior, com teste |
| produto | 2. O passo 6 não diz qual paciente reclassificar | baixa | **Aplicado.** Carlos, com os campos obrigatórios |
| produto | 3. A tela da gestão não tem critério de aceite | baixa | **Aplicado.** Há bullet no CA3 e conferência no passo 1 |
| arquiteto | 1. O timeout de `pedir` só tem varredura | baixa | **Aplicado.** Teste com `fetch` falso sobre `portasDaAutenticacao` |
| seguranca | 1. Depois de troca incerta, a reemissão sobrescreve a definitiva | baixa | **Aplicado.** O item (c) cita o caso em sequência e a releitura, e o CA3 tem ressalva |
| seguranca | 2. O prazo global em `pedir` desloga a gestão sem revogar | baixa | **Aplicado.** O prazo virou opcional e só o atendimento o usa. As outras rotas não mudam |
| seguranca | 3. A tela da temporária passa a exibir a credencial completa | baixa | **Aplicado.** A linha "Login" sai (ela tinha entrado na rodada 8, produto-3). **Divergência** entre produto (rodada 8) e seguranca (rodada 11): prevaleceu seguranca, porque a frase já diz que o login é o e-mail digitado por quem cadastra |


Rodada 12: `spec-feature-6b3efdd567ba-20261224T170856`, `--sensivel sim`. Os três papéis com parecer `ok`, executor `claude` (`claude-opus-5-6`), sem divergências. Todos os achados são baixos.

| Papel | Achado | Sev. | Destino |
|---|---|---|---|
| produto | 1. A etiqueta segue o ofício, não o papel logado (§2.7) | baixa | **Aplicado como registro.** O desvio da §2.7 está nas Technical Decisions e fica para o #33. A etiqueta do protótipo foi mantida |
| produto | 2. O CA5 não cobre resultados visíveis do desenho | baixa | **Aplicado.** O CA5 lista o resultado de cada conduta, a limpeza do formulário e quem cada busca acha. O passo 6 ganhou "Exame ou vacina" |
| arquiteto | 1. A ordem entre guardar e revogar o token anterior se contradiz | baixa | **Aplicado.** Guarda primeiro e revoga depois. O teste confere a ordem |
| arquiteto | 2. A recusa na abertura de `/entrar` pode apagar sessão recém-criada | baixa | **Aplicado.** `esquecerSessao(tokenEsperado)`, com teste |
| seguranca | 1. Ordem da revogação do anterior | baixa | **Aplicado** (mesmo que arquiteto-1) |
| seguranca | 2. `EXCECOES` não acusa rota sumida | baixa | **Aplicado.** Há asserção do registro em `app.module.ts` e do decorator |

**Encerramento do painel.** Doze rodadas. As rodadas 11 e 12 trouxeram só achados baixos (ordem de chamadas, texto de critério, registro de risco), nenhum `alta` em rodada alguma, e nenhuma divergência `alta` de `produto` ou `seguranca` ficou aberta. As correções da rodada 12 foram aplicadas no texto **sem uma 13ª rodada**. São ajustes de ordem e de redação sobre decisões que o painel já tinha aprovado, e a classificação de sensibilidade foi refeita depois deles.


## Technical Decisions

- **Endpoint na API, não na autenticação.** A troca entra como `PUT /atendimento/senha` na API, no padrão de `PUT /gestao/senha`. A API confere perfil, papel e situação no banco dela e ativa o convite. Descartado: o `PUT /v1/senha` direto na autenticação, que está na branch do #73 (decisão de 17/12, escopo #73). Ele não está na `dev` e não sabe da `situacao`. **Risco de conflito com o #73**: quando o #73 juntar, `apps/atendimento/app/entrar/page.tsx` e um `sessao.ts` dele vão conflitar com os deste card. Quem juntar o segundo resolve mantendo o fluxo deste card e a chamada da agenda do #73.
- **Ativação dentro da transação, antes da chamada que revoga.** A autenticação apaga todas as sessões da conta ao gravar a senha (`services/autenticacao/src/aplicacao/contas.ts:58`). Por isso a ativação não pode esperar um `/eu` com o token antigo. O `update` de `situacao` fica numa transação com `select … for update`, aberta antes de chamar a autenticação, e o commit só sai se ela confirmar. Assim uma falha não deixa `ativo` com senha temporária. O caso raro em que a autenticação gravou mas a resposta se perdeu (timeout) faz rollback e deixa `convite_pendente` com senha definitiva. O próximo login corrige isso sozinho: `lerEu` ativa quem não tem `UPDATE_PASSWORD` (`services/api/src/eu.ts:14-55`). A tela manda tentar a senha nova. Descartado: ativar depois da troca, fora da transação (contraria o card); segurar a transação sem timeout (os timeouts de `pedir` e `definirSenhaDefinitiva` limitam o lock a 15 s; depois disso o lock já não protege contra a gravação atrasada da autenticação, risco registrado no item (c) dos pré-requisitos).
- **Coerência de papel em validar pela conta da autenticação.** O perfil `profissional` passa pelo mesmo `lerContaAutenticacao` + `parPapelPerfilValido` que `admin` e `gestor` usam. O papel do token não basta, porque a gestão pode trocar o papel da conta depois do login. Descartado: conferir só no cliente, porque um token de cidadão com `usuario.perfil` errado passaria em qualquer outro cliente.
- **Token só no storage depois da decisão.** Isso mantém a decisão de 17/12 (`/entrar` guarda o token só quando a API aceita o profissional). Recusa revoga no servidor e só depois limpa. Rede fora do ar no login também revoga, para não sobrar sessão órfã no Redis. Na `/estacao` não revoga, porque a sessão pode estar boa e a falha ser da API.
- **Depois da troca, entrar de novo.** O cliente não guarda a senha para entrar sozinho. Segue o molde da gestão (`apps/gestao/app/(publico)/entrar/primeira-senha/formulario.tsx:49-57`). Descartado: login automático com a senha nova, que exigiria manter a senha em memória entre páginas.
- **Homepage não redireciona.** Com sessão válida, o botão vira "Abrir a estação". Assim a apresentação continua visível para quem está logado. Descartado: `router.replace("/estacao")` automático.
- **Nome do profissional vem do login.** `POST /v1/sessoes` já devolve `nome` (medido), guardado em `todasaude.atendimento.usuario`. Descartado: acrescentar `nome` a `GET /eu`, que mexeria num contrato sem necessidade.
- **Ofício inicial pelo papel da conta, seletor livre.** O seletor do protótipo continua livre, porque é demonstração. Começa no ofício do papel: odontologia, sem ofício no protótipo, cai em "Médico de família", o padrão dele. O autor da conduta simulada é o nome do profissional logado, com o papel da conta entre parênteses, e a etiqueta é a do ofício escolhido, como no protótipo (linha 751). Isso diverge da §2.7 ("O autor é o papel logado"): uma enfermeira que salva com o seletor em "Médico de família" gera a etiqueta "Medicina" com "(Enfermagem)" no autor. Na demonstração, o seletor é livre para mostrar os três roteiros. No #33, a etiqueta passa a vir do papel logado.
- **Demonstração honesta.** Os textos de sincronização e os avisos dizem "na demonstração" e "no produto". Assim a tela não afirma que algo chegou ao app do paciente. A estação não toca rede nem storage, e um teste de varredura garante isso. Descartado: ligar a fila aos pacientes reais da API (decisão de 24/12: fica para o #33).
- **Sem `@todasaude/api-client`.** O `entrar`/`sair` desse pacote usam cookie da API (`packages/api-client/src/sessao.ts:5-14`), que é o fluxo do paciente. O atendimento usa Bearer no `sessionStorage`, como a gestão. Por isso a sessão fica em `apps/atendimento/app/sessao.ts` e `credencial.ts`.
- **Sem link de "Esqueci a senha", com texto honesto.** O link fica para o #40, que cria a rota e põe os links em `/` e `/entrar`. Até lá, a gestão só reemite senha temporária para `convite_pendente` (`profissionais.service.ts:366-367`). Por isso o texto de `/entrar` não promete ajuda a quem já ativou a conta.
- **Teto de três trocas simultâneas.** O `nowait` só protege contra envios repetidos da mesma conta. Dez primeiros acessos ao mesmo tempo, com a autenticação travada, ocupariam o pool padrão de 10 conexões. O contador em memória (por processo) limita isso a 3 e responde 409 com frase própria ("Muitas trocas de senha ao mesmo tempo."). Descartado: mexer no tamanho do pool, que afeta a API toda.
- **Lock `nowait` e releitura da conta.** O lock de linha fica aberto durante a releitura e a troca na autenticação, até 15 s. Com `for update nowait`, um segundo envio da mesma conta recebe 409 na hora, sem esperar com uma conexão presa. Assim cada conta prende no máximo uma conexão. Reler a conta depois do lock impede que um envio atrasado regrave a senha de quem acabou de trocar. Descartado: trocar a senha primeiro e ativar depois, numa transação curta (sugestão do arquiteto). Seria mais leve para o pool, mas contraria a decisão fechada no despacho ("conclui `convite_pendente → ativo` antes da revogação de sessões").
- **401 da API conferido na autenticação.** `verificarToken` devolve `null` em qualquer erro (`autenticacao.ts:32-42`), então autenticação fora do ar vira 401 na API. Mudar isso mexeria em todos os chamadores. Fica do lado do app: diante de um 401, o app consulta `GET /v1/sessoes/atual`, e só recusa e revoga quando a autenticação responde. Queda vira `indisponivel`.
- **Revogação com retorno.** `revogar` tenta duas vezes e diz se confirmou. O "Sair" apaga a sessão guardada de qualquer jeito, porque o navegador não pode ficar com ela, e avisa em `/` quando o servidor não confirmou.
- **Sem semente de profissional no `dev`.** Criar um profissional de demonstração mexeria em `./dev.sh seed`, fora do escopo. O roteiro de cadastro pela gestão (Verificação pós-deploy, passo 1) vai na descrição da PR.
- **Pré-requisitos de segurança antes do #33 (prontuário real na estação).** Com dados fictícios, os riscos abaixo são aceitos neste card. Estão registrados no cofre (pendência no escopo `edi2117/toda-saude#104`), e esta spec, publicada no card #104, cita o #33, o que deixa a referência cruzada na linha do tempo do #33. Quem promover o #33 transforma (a)–(h) em critérios bloqueantes dele. Não se escreve no #33 a partir deste card. Os riscos: (a) sessões antigas na troca incerta (abaixo); (b) inativar não derruba a sessão Bearer (abaixo); (c) `emitirSenhaTemporaria` lê a ficha sem lock (`services/api/src/profissionais/profissionais.service.ts:366-371`). Uma reemissão pela gestão que corra junto com a troca pode chegar à autenticação depois da senha definitiva e regravar uma temporária conhecida da gestão. A correção é travar a mesma linha de `usuario` com `for update nowait` nessa rota e reler a conta na autenticação, respondendo 409 quando `senhaTemporaria !== true`. Isso cobre também o caso em sequência: depois de uma troca incerta que ficou `convite_pendente` com senha definitiva, uma reemissão passaria pela trava de `situacao` e trocaria a senha por uma que o operador vê. A edição de ficha tem risco parecido: `atualizarConta` na autenticação regrava o objeto inteiro, `senhaHash` incluso (`services/autenticacao/src/aplicacao/contas.ts:70-78`), e uma edição que corra junto com uma troca incerta pode restaurar o hash da temporária. Pior: um PATCH atrasado que leu a conta antes de uma troca **confirmada** e grava depois dela também desfaz a troca. O mesmo vale para a própria troca de senha. Depois do prazo de 10 s, o abort encerra só a espera da API, e `definirSenha` (`contas.ts:40-59`) segue: ela lê a conta e grava o objeto inteiro (`prisma.conta.update({ data: conta })`). Uma gravação atrasada pode repor e-mail ou papel antigos, se uma edição de ficha entrou no lock solto, ou repor a senha A, se a pessoa trocou de novo para a senha B. A correção também fica na autenticação: `definirSenha` grava só `senhaHash` e `senhaTemporaria`, com condição sobre o hash lido. A correção é `atualizarConta` gravar só login, e-mail e papel. Enquanto isso, a edição de ficha segura o lock sem prazo, e `atualizarLogin` não ganha timeout neste card. Prazo ali só é seguro depois dessa correção, com auditoria `atualizar-login-incerto`; (d) o login (`POST /v1/sessoes`) não tem limite de tentativas nem log de falhas, e o login do profissional é o e-mail, previsível; (e) o Bearer de 8 h fica em `sessionStorage`, legível por script, e o app não tem CSP (`apps/atendimento/next.config.ts` é `{}`). Antes do #33: CSP restritiva ou cookie HttpOnly; (f) `RECUPERACAO_DIRETA` desligada; (g) toda rota clínica do #33 precisa de um guard de profissional no servidor (perfil `profissional`, papel clínico lido da conta, `situacao = 'ativo'`, sem senha temporária e com escopo de cliente e unidade), no molde de `exigirGestaoLocal` (`guard.ts:108-171`). Hoje `abrirSessao` e `lerEu` não recusam conta bloqueada nem com senha temporária. `decidirAcesso` é só navegação no navegador, não controle de acesso; (h) a senha temporária não tem validade: `autenticacao_conta` só tem `senha_temporaria boolean` (`services/autenticacao/src/main.ts:49`), e quem a viu na tela pode definir a senha definitiva a qualquer tempo antes do primeiro acesso. Antes do #33: data de emissão, prazo curto e recusa no login depois do vencimento.
- **Partes da §2 que ficam para o #33.** O critério que gerou cada alerta do copiloto (§2.5 e §2.9), os dados de controle editáveis (§2.4), o roteiro por ciclo (§2.6) e a pré-visualização do cartão (§2.3) não estão na tela `atendimento()` do protótipo e dependem do prontuário real. O tipo sanguíneo entra, porque o dado existe no protótipo (`blood`).
- **Prescrição aberta a todos os ofícios na demonstração.** A §2.2 e a §2.9 dizem que a prescrição segue o conselho e o protocolo. O card e o protótipo pedem os quatro tipos de conduta em qualquer ofício, e a estação os mantém. O formulário avisa isso com `estacao.condutaRessalva`. No #33, a competência por conselho entra junto com a conduta real.
- **Limitação: inativar não derruba a sessão Bearer.** `inativarUsuario` apaga só as sessões por cookie da API (`services/api/src/usuarios/usuarios.service.ts:527-528`), não as da autenticação. Por isso a estação refaz a consulta ao voltar o foco para a aba (no máximo a cada 60 s) e a cada abertura. Uma aba aberta e em uso contínuo segue até o próximo foco ou recarga. Hoje isso é aceitável, porque os dados são fictícios. Encerrar as sessões da autenticação na inativação fica junto da pendência abaixo, como pré-requisito do #33.
- **Risco residual: sessões antigas na troca incerta.** A autenticação grava o hash e só depois apaga as sessões (`services/autenticacao/src/aplicacao/contas.ts:53-58`), sem atomicidade. Se o Redis falhar entre as duas etapas, outras sessões abertas com a senha temporária continuam valendo por até 8 h (`VALIDADE_SEGUNDOS`, `services/autenticacao/src/portas/repositorios.ts:59`). Como a conta já não tem `UPDATE_PASSWORD`, a estação as aceita. Hoje o impacto é baixo, porque a estação só tem dados fictícios. Fica registrado como pendência (decisão no cofre), a resolver na autenticação antes de o prontuário real (#33) chegar à estação. Mexer em `services/autenticacao` está fora deste card.
- **Recuperação de senha fora deste card.** Nenhuma tela da gestão reemite senha temporária para profissional. No `dev`, existe a redefinição direta `/entrar/esqueci` da gestão (`POST /v1/senha/redefinir`, `services/autenticacao/src/aplicacao/contas.ts:86-96`, ligada por `RECUPERACAO_DIRETA`), que troca a senha só com o login, sem conferência. A estação e o cadastro da gestão deixam de apontar para ela, porque é o atalho que o #40 substitui pelo pedido com conferência. `/entrar` diz só que a recuperação ainda não existe.
- **Risco residual: a redefinição direta contorna a primeira senha no `dev`.** Com `RECUPERACAO_DIRETA` ligada, quem sabe o e-mail de um profissional define a senha dele e entra. `lerEu` ainda ativa a conta (`services/api/src/eu.ts:14-55`), pulando `PUT /atendimento/senha` e a auditoria `trocar-senha`. A flag vem desligada fora do `dev` (`services/autenticacao/src/main.ts:66`) e precisa continuar assim em qualquer ambiente com prontuário real (#33). Recusar papéis clínicos em `redefinirPeloLogin` já está no escopo do #40 (decisão de 24/12, "bloqueio de profissionais em redefinirPeloLogin").
- **Serviço social sem CBO no catálogo.** O catálogo só dá papel `apoio` a CREFITO, CRFa, CRP e CRN (`services/api/src/profissionais/cbo.ts:10-14`). Não há assistente social (CRESS), então hoje ninguém entra com esse ofício. A homepage mantém o cartão "Serviço social e equipe multi" porque ele descreve a equipe da §2.2, não as contas de hoje. O ofício "Serviço social" fica disponível no seletor da demonstração, e a autoria mostra o papel real da conta. Incluir o CBO de assistente social é limitação conhecida, a tratar no catálogo (#13 cuida do cadastro com CBO), fora deste card.
- **Frase da gestão corrigida.** O cadastro de profissional manda abrir `/entrar/esqueci` da gestão (`apps/gestao/app/cadastros/profissionais/novo/page.tsx:124`), que é a redefinição direta do `dev`. Com a primeira senha no atendimento, a frase passa a apontar o fluxo certo e diz que o login é o e-mail (`criar.ts:195`). Na gestão, mudam só essa frase e o teste que a afirma. A tela não mostra o e-mail ao lado da senha, para um print não juntar login, senha e endereço: a frase já diz que o login é o e-mail do cadastro, que quem cadastra acabou de digitar.
- **`status.tsx` removido.** A homepage nova não mostra a saúde dos serviços, e ninguém mais o importa.

## Coding Standards

- TypeScript estrito como o resto do repo; nomes e mensagens em pt-BR; sem comentário que repete o código.
- API: o mesmo formato de erro dos controllers vizinhos (`ErroHttp` → `HttpException({ mensagem }, status)`). SQL parametrizado. Nada de `console.log`, só `Logger` do Nest.
- App: componentes de cliente com `"use client"`; navegação com `window.location.assign/replace`, como na gestão; todas as frases vêm de `textos.ts`; classes CSS do protótipo com os mesmos nomes.
- Todo `fetch` novo leva `AbortSignal.timeout`: 10 s no app (45 s no `PUT /atendimento/senha`), 10 s em `definirSenhaDefinitiva` e 5 s em `lerUsuario`, os dois só quando chamados por `PUT /atendimento/senha`.
- Nada além do especificado: sem agenda, sem esqueci a senha, sem prontuário real, sem mexer em `apps/paciente`, `packages/` ou `services/autenticacao`, e em `apps/gestao` só a frase da linha 124 de `cadastros/profissionais/novo/page.tsx`.
