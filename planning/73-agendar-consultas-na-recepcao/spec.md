# Agendar consultas na recepção — Spec

A equipe da UBS não tem como marcar, cancelar ou remarcar consulta. Esta entrega põe no app de atendimento o fluxo da recepção: achar e fixar o paciente, ver a semana de um profissional, marcar num horário livre, cancelar com motivo e reagendar sem perder o horário antigo se o novo falhar.

Profundidade: **Completa** (cria tabelas, rotas, regra de acesso e telas).

## References

- Card: [#73](https://github.com/edi2117/toda-saude/issues/73) — repo `edi2117/toda-saude`
- Origem: cofre `healthcare`, `openspec/changes/agendamento-paciente-recepcao/` (tasks, proposal, design e spec)
- Regra de unidade: `openspec/changes/app-atendimento/specs/cadastro-equipe/spec.md` e `documentos/ESPECIFICACAO-CADASTROS.md`, seções 3.3, 6 e 7

## Execution

- Repo: `edi2117/toda-saude` (working dir `toda-saude-municipal-ia/` no workspace)
- Base branch: `dev`
- Feature branch: `feat/73-agendar-consultas-na-recepcao`

## Requisitos & critérios de aceite

Vocabulário: **equipe** é qualquer profissional com conta `ativo` (papéis `medicina`, `enfermagem`, `odontologia`, `apoio`). **Horário** é um bloco fixo de 30 minutos que começa em `:00` ou `:30`. Hora é sempre a de parede de `America/Sao_Paulo`.

1. **Buscar e fixar o paciente.** Dado um profissional ativo em `/agenda`, quando digita 3 ou mais caracteres de nome ou CPF e para por 300 ms, então vê até 20 pacientes ativos da própria unidade, com nome e CPF. Com menos de 3 caracteres nenhuma consulta sai. Sem resultado: `Nenhum paciente encontrado.` Falha: mensagem e botão `Tentar novamente`. Escolher um paciente mostra o cartão fixo com nome, CPF e `Trocar Paciente`, e esconde a busca. Filtros e grade só existem com paciente fixado.
2. **O acesso não atravessa unidade.** Dado um paciente de outra unidade ou sem unidade, quando a equipe busca por nome ou CPF, então ele não aparece. Token de gestão, token de cidadão, conta bloqueada e convite pendente recebem 403 em todas as rotas `/atendimento/*`; sem sessão, 401.
3. **Cadastro rápido.** Dado que o paciente não existe, quando a equipe salva nome, CPF, nascimento e telefone no modal, então a ficha nasce na unidade do profissional, origem `equipe`, sem usuário, e já fica fixada. CPF já cadastrado responde 409, não grava e não revela dado de ficha de outra unidade.
4. **Expediente e bloqueios.** Dado um profissional da unidade, quando a equipe grava os intervalos da semana ou um bloqueio, então eles persistem no PostgreSQL e a grade passa a refleti-los. Gravar expediente ou bloqueio que atinja consulta futura já marcada responde 409 sem gravar.
5. **Grade.** Dado paciente fixado e profissional escolhido, então a grade abre na semana atual, com 7 colunas, 00h–23h, linhas de 30 minutos, navegação `‹`, `Hoje`, `›`, dia atual destacado e as visões Semana, Dia e Lista. Horários livres, ocupados e bloqueados têm cor **e** texto diferentes; fora do expediente aparece sombreado.
6. **Marcar.** Dado um horário livre, quando a equipe o aciona por mouse ou teclado, então um modal mostra paciente, profissional, especialidade, data e hora já preenchidos. Confirmar grava e o horário vira ocupado. Enquanto grava, o botão fica desabilitado com `Agendando…`. Se outra pessoa marcou antes: 409, nada gravado, o modal mostra a mensagem. De duas marcações simultâneas do mesmo horário, exatamente uma grava.
7. **Detalhes.** Dado um horário ocupado, quando acionado, então o modal mostra paciente, profissional, especialidade (descrição do CBO) e horário.
8. **Cancelar.** Dado uma consulta futura, quando a equipe cancela, então precisa escrever o motivo (3 a 500 caracteres) e acionar `Confirmar cancelamento`. O horário volta a ficar livre, e motivo, autor e data ficam gravados. Sem motivo: 400. As próximas consultas do paciente fixado aparecem no cartão dele e abrem o mesmo modal, sem procurar profissional por profissional.
9. **Reagendar.** Dado uma consulta futura, quando a equipe escolhe outro horário livre do mesmo profissional e confirma, então a antiga fica cancelada e a nova criada na mesma transação. Se o novo horário não estiver livre: 409 e a consulta antiga continua marcada.
10. **Primeiro acesso.** Dado um profissional criado na gestão com senha temporária, quando entra em `/entrar` do atendimento, então define a própria senha ali mesmo, a conta passa a `ativo` e ele chega a `/agenda`, sem chamada manual à API.
11. **Verificação.** Os testes novos e os existentes de profissional e unidade passam, o typecheck de `api`, `autenticacao`, `atendimento` e `gestao` fica sem erro, e os critérios 1 a 10 são exercitados em tela **antes do merge**. Nenhuma resposta usada por `apps/gestao` muda, e a gestão não ganha rota de paciente.

## Premissas medidas

Tudo medido em 17 dez 2026, com `origin/dev` em `77e8d89` e o PostgreSQL local `todasaude` (`127.0.0.1:5432`), que é o ambiente dev.

| Premissa | Prova | Resultado |
| --- | --- | --- |
| Não há tabela de agenda em nenhuma branch remota | `git grep -i "create table.*(consulta\|agend\|expediente)"` nos `*.sql` de todas as `refs/remotes/origin` | zero linhas |
| A API não tem rota `/atendimento/*` nem `/pacientes` | `curl localhost:4010/atendimento/profissionais` e `/pacientes` | 404 nas duas |
| `paciente` exige `email`, `logradouro`, `numero`, `bairro` e `municipio` | `\d paciente`; `services/api/migrations/001_cadastro_acesso.sql:15-36` | as cinco são `not null`; o cadastro de 4 campos não grava sem mudar isso |
| `paciente` está vazia no dev | `select count(*) from paciente` | 0 |
| `profissional.unidade` é texto livre, `paciente.unidade_id` é uuid sem FK | `services/api/db/001_profissional.sql:17`; `001_cadastro_acesso.sql:32`; `apps/gestao/app/cadastros/profissionais/formulario.tsx:394-395` | confirmado |
| O nome da unidade na ficha casa com o cadastro sem ambiguidade onde existe | consulta com a dobra desta spec, e a 008 aplicada numa cópia descartável do banco dev | 45 unidades, 0 nomes repetidos; 2 de 42 profissionais recebem `unidade_id` (os dois em `UBS Centro`) |
| Renomear a unidade não atualiza a ficha do profissional, e o nome de unidade não é único | `services/api/src/unidades/unidade.service.ts`, `atualizarUnidade`; `services/api/db/006_unidades.sql:17` só tem `unique (email)` | confirmado |
| Ninguém está ativo ainda | `select tipo, situacao, count(*) from usuario` | 42 profissionais `convite_pendente`, 1 administrador |
| O profissional não tem como trocar a própria senha temporária | `services/autenticacao/src/adaptadores/http/*.ts`: a troca exige `x-chave-interna`, e `POST /v1/senha/redefinir` exige `RECUPERACAO_DIRETA`; a spec da #40 (linhas 30 e 237) põe isso fora dela | confirmado: fora do dev ninguém fica `ativo` |
| Sem senha temporária, o `GET /eu` ativa a conta | conta criada por `POST /profissionais`, senha definida e login em `/entrar` num Chrome, na pilha isolada do plano de testes | `Senha definida.`; `usuario.situacao` = `ativo` |
| CPF repetido vai para o log do PostgreSQL | dois `insert` do mesmo CPF e `docker logs todasaude-postgres` | o CPF aparece em `DETAIL: Key (cpf)=(…)`; com `on conflict (cpf) do nothing` volta zero linhas e nenhum erro |
| A branch roda em tela sem tocar o stack dev | os três processos em 4120, 4110 e 3112, com banco e base Redis próprios | os três respondem; a API recusa a origem `:3112` (`services/api/src/cors.ts:5-12`) e o Chrome de teste entra com `--disable-web-security` |
| O catálogo não tem CBO de recepcionista | `select … from cbo where descricao ilike '%recep%' or codigo like '4%'` | zero linhas |
| A migration desta spec aplica sobre o schema do dev e sobre um banco vazio, duas vezes seguidas | bancos descartáveis criados e apagados nesta sessão; runner `services/api/src/db/migrate.ts` | 9 migrations registradas, sem erro |
| A `007_paciente_prontuario.sql` da #70, já aplicada no dev e ainda fora de `origin/dev`, convive com a 008 | aplicada antes e depois da 008 nos bancos descartáveis | sem erro nas duas ordens |
| Índice único parcial resolve a corrida | dois `insert` simultâneos, pacientes diferentes, mesmo profissional e horário | um `COMMIT`, um `23505 agendamento_profissional_inicio_key` |
| Reagendar para horário ocupado não perde o antigo | `update` + `insert` conflitante + `rollback` | as duas consultas continuam `agendado` |
| FullCalendar 6 serve em React 19 | `npm view` e protótipo em Chrome, fusos `America/Sao_Paulo` e `Asia/Tokyo` | `6.1.22`, MIT, peer `^19`; 7 colunas, 48 linhas; bloqueio de vários dias aparece nas três visões; evento recebe foco e Enter aciona `eventClick`; as horas não mudam com o fuso do navegador quando `timeZone="UTC"` |
| A `latest` do FullCalendar é a 7.2.0, sem `timegrid` e `list` na mesma versão | `npm view @fullcalendar/{react,timegrid,list}` | `react` 7.2.0; `timegrid` e `list` em 6.1.22 |
| CORS aceita `PUT` e `DELETE` do app de atendimento | `OPTIONS` com `Origin: http://localhost:3012` em `:4010` e `:4020` | permitido |
| Typecheck parte verde | `tsc --noEmit` em `api`, `atendimento` e `gestao` no checkout dev | 0 erro nos três |

## Technical Overview

- A API ganha o módulo `services/api/src/atendimento/`, com prefixo de rota `/atendimento`. Uma guarda única, `exigirEquipe`, resolve quem é o profissional e qual é a unidade dele, por `profissional.unidade_id`, e toda consulta SQL filtra por essa unidade.
- O serviço de autenticação ganha a troca da senha temporária pelo dono da conta, só no primeiro acesso.
- O PostgreSQL é a única fonte. Um índice único parcial garante um agendamento ativo por profissional e horário. Uma trava de transação por profissional ordena marcar, reagendar, bloquear e mudar expediente.
- Os horários livres são calculados na API (`livres`), com a mesma função que valida a marcação. A tela só desenha.
- A tela é `/agenda` em `apps/atendimento`, com FullCalendar 6.1.22, e `/agenda/expediente` para configurar.
- Data e hora trafegam como texto de parede `YYYY-MM-DDTHH:mm`, sem fuso.

## Implementation Details

### Banco — `services/api/db/008_agenda.sql`

Conteúdo exato (é o que foi medido):

```sql
alter table paciente alter column email drop not null;
alter table paciente alter column logradouro drop not null;
alter table paciente alter column numero drop not null;
alter table paciente alter column bairro drop not null;
alter table paciente alter column municipio drop not null;

create index paciente_unidade_ativo_idx on paciente (unidade_id) where situacao = 'ativo';

alter table profissional add column unidade_id uuid references unidade (id);
update profissional p
set unidade_id = u.id
from (
  select min(id::text)::uuid as id,
         translate(lower(normalize(btrim(nome), NFC)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') as chave
  from unidade
  group by 2
  having count(*) = 1
) u
where translate(lower(normalize(btrim(p.unidade), NFC)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') = u.chave;
create index profissional_unidade_id_idx on profissional (unidade_id);

create table agenda_expediente (
  id uuid primary key,
  profissional_id uuid not null references profissional (id),
  dia_semana smallint not null check (dia_semana between 0 and 6),
  inicio time not null check (extract(minute from inicio) in (0, 30) and extract(second from inicio) = 0),
  fim time not null check (extract(minute from fim) in (0, 30) and extract(second from fim) = 0),
  check (fim > inicio),
  unique (profissional_id, dia_semana, inicio)
);

create table agenda_bloqueio (
  id uuid primary key,
  profissional_id uuid not null references profissional (id),
  inicio timestamp not null,
  fim timestamp not null,
  motivo text check (motivo is null or char_length(motivo) between 1 and 200),
  criado_em timestamptz not null default now(),
  criado_por uuid not null references usuario (id),
  check (fim > inicio)
);
create index agenda_bloqueio_profissional_inicio_idx on agenda_bloqueio (profissional_id, inicio);

create table agendamento (
  id uuid primary key,
  profissional_id uuid not null references profissional (id),
  paciente_id uuid not null references paciente (id),
  unidade_id uuid not null references unidade (id),
  inicio timestamp not null check (extract(minute from inicio) in (0, 30) and extract(second from inicio) = 0),
  situacao text not null check (situacao in ('agendado', 'cancelado')),
  reagendado_de uuid unique references agendamento (id),
  motivo_cancelamento text check (motivo_cancelamento is null or char_length(motivo_cancelamento) between 3 and 500),
  cancelado_em timestamptz,
  cancelado_por uuid references usuario (id),
  criado_em timestamptz not null default now(),
  criado_por uuid not null references usuario (id),
  check (
    (situacao = 'agendado' and motivo_cancelamento is null and cancelado_em is null and cancelado_por is null)
    or (situacao = 'cancelado' and motivo_cancelamento is not null and cancelado_em is not null and cancelado_por is not null)
  )
);
create unique index agendamento_profissional_inicio_key on agendamento (profissional_id, inicio) where situacao = 'agendado';
create unique index agendamento_paciente_inicio_key on agendamento (paciente_id, inicio) where situacao = 'agendado';
```

`dia_semana`: 0 é domingo, como em `Date.getUTCDay()` e no FullCalendar. O runner já aplica todo `NNN_*.sql` pendente (`services/api/src/db/migrate.ts:134-143`); não muda.

### Vínculo do profissional com a unidade

`services/api/src/texto.ts` (novo) exporta `dobra(expressao: string)`, que devolve o `translate(lower(normalize(btrim(expressao), NFC)), …)` da migration. `services/api/src/profissionais/unidade.ts` (novo) exporta `resolverUnidade(cliente, texto): Promise<string | null>`: o `id` quando **exatamente uma** unidade tem a mesma dobra do texto; senão `null`.

- `criarProfissional` (`criar.ts`) grava `unidade_id = resolverUnidade(corpo.unidade)`.
- `atualizarProfissional` (`profissionais.service.ts`) resolve de novo se o texto da unidade mudou **ou** se `unidade_id` é nulo; senão mantém o que está gravado. O `select` `FICHA` passa a ler `p.unidade_id`.

Toda mudança de `unidade_id`, na criação ou na edição, inclusive para nulo, grava auditoria com `ficha 'profissional'`, `campo 'unidadeId'` e os valores anterior e novo, porque é ela que dá acesso a paciente. Na criação, só quando o vínculo nasce.

A resposta das rotas de profissional não muda: `unidadeId` não sai no JSON. Renomear uma unidade, ou cadastrar outra com o mesmo nome, não altera vínculo já gravado. Quem está sem vínculo se resolve abrindo a ficha na gestão, acertando o nome e salvando. Se o vínculo aponta para uma unidade e o texto diz outra, a correção é trocar o texto, salvar, pôr o nome certo e salvar de novo. A consulta 5 da verificação pós-deploy mostra os dois casos.

### Primeiro acesso — `services/autenticacao`

`PUT /v1/senha`, em `sessoes.controller.ts`, com `Authorization: Bearer` e `{ senhaAtual, senhaNova }`. A regra mora em `trocarSenhaTemporaria(deps, token, senhaAtual, senhaNova)`, em `aplicacao/contas.ts`, nesta ordem:

| Condição | Resposta |
| --- | --- |
| Sessão inválida | 401 `Sessão inválida.` |
| A conta não está com senha temporária | 409 `A senha desta conta já foi definida.` |
| `senhaAtual` não confere | 403 `A senha atual não confere.` |
| `senhaNova` fora de 8 a 128 caracteres | 400 `A senha nova precisa ter de 8 a 128 caracteres.` |
| `senhaNova` igual à atual | 400 `Escolha uma senha diferente da atual.` |

Passando, chama `definirSenha(deps, conta.id, senhaNova, false)`, que já encerra as sessões da conta, e responde 200 `{ ok: true }`. Senha não entra em log. O CORS de lá já aceita `PUT`.

### Contratos — `packages/contracts/src/agenda.ts`

Importa de `./profissional.ts`, que passa a **exportar** `soDigitos`, `cpfValido` e `dataCalendario` (hoje privadas, linhas 44, 58 e 86), além de `texto` e `hojeSaoPaulo`, já exportadas. Nenhuma outra mudança nesse arquivo.

Esquemas zod, com a mensagem exata:

- `corpoPacienteRapido`: `nome` = `texto("Nome", 200)`; `cpf` = só dígitos, `cpfValido`, senão `CPF inválido.`; `nascimento` = `dataCalendario` e `<= hojeSaoPaulo()`, senão `Data de nascimento inválida.` (ausente: `Preencha Data de nascimento.`); `telefone` = só dígitos, `/^\d{10,11}$/`, senão `Telefone inválido.`
- `corpoExpediente`: `{ intervalos: { diaSemana: inteiro 0–6, inicio, fim }[] }`, no máximo 42. `inicio` e `fim` casam `/^([01]\d|2[0-3]):(00|30)$/`. Forma errada: `Expediente inválido.` `fim <= inicio`: `O fim tem que ser depois do início.` Dois intervalos do mesmo dia que se sobrepõem: `Há intervalos sobrepostos no mesmo dia.` Encostar (`12:00`–`12:00`) é permitido. Lista vazia é permitida e apaga o expediente.
- `corpoBloqueio`: `{ inicio, fim, motivo? }`, com `inicio` e `fim` no formato de momento abaixo. Forma errada: `Bloqueio inválido.` `fim <= inicio`: `O fim tem que ser depois do início.` Mais de 366 dias: `O bloqueio aceita no máximo 366 dias.` `motivo`: `trim`, vazio vira `null`, até 200: `Motivo aceita no máximo 200 caracteres.`
- `corpoAgendamento`: `{ profissionalId: uuid, pacienteId: uuid, inicio: momento }`. Erro: `Agendamento inválido.`
- `corpoCancelamento`: `{ motivo }`, `trim`, mínimo 3: `Informe o motivo do cancelamento.`; máximo 500: `Motivo aceita no máximo 500 caracteres.`
- `corpoReagendamento`: `{ inicio: momento }`. Erro: `Escolha um horário válido.`

`momento`: `/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):(00|30)$/` com `dataCalendario` na parte da data.

`packages/contracts/src/index.ts` reexporta os seis. A API carrega com o mesmo truque de `unidade.service.ts:36-46`, numa função `carregarEsquemasAgenda(diretorio)` em `services/api/src/atendimento/esquemas.ts`, que devolve os seis de uma vez. O arquivo não se chama `paciente.ts` porque a #70 já usa esse nome na branch dela.

### Guarda — `services/api/src/atendimento/equipe.ts`

`exigirEquipe(autorizacao, deps): Promise<{ usuarioId; profissionalId; unidadeId; unidadeNome }>`, sobre `abrirSessao` (`services/api/src/auth/guard.ts:46`), nesta ordem:

| Condição | Resposta |
| --- | --- |
| Sem token ou sessão inválida | 401 `Sessão inválida.` (já vem de `abrirSessao`) |
| `tipo` diferente de `profissional`, ou sem linha em `profissional` | 403 `Só a equipe da unidade usa a agenda.` |
| `situacao = 'bloqueado'` | 403 `Esta conta está inativa.` |
| `situacao = 'convite_pendente'` | 403 `Defina a sua senha antes de usar a agenda.` |
| `profissional.unidade_id` é nulo | 403 `Sua ficha não está ligada a uma unidade cadastrada. Peça à gestão para corrigir a unidade e salvar.` |

A autorização roda **antes** da validação do corpo, como nas rotas existentes. Parâmetro `:id` que não é uuid responde o mesmo 404 do recurso inexistente.

**Profissional da unidade**: `p.unidade_id` igual ao do ator. **Agendável**: da unidade e `usuario.situacao <> 'bloqueado'` (`convite_pendente` pode ter agenda: ter login não é condição para atender).

### Rotas — `services/api/src/atendimento/atendimento.controller.ts`

Um controller, com `deps()` e `chamar()` no padrão de `unidade.controller.ts:110-123`, registrado em `app.module.ts`. Os `GET` levam `@Header("Cache-Control", "no-store")`.

| Rota | Corpo ou query | Sucesso |
| --- | --- | --- |
| `GET /atendimento/profissionais` | — | 200 `ProfissionalAgenda[]` |
| `POST /atendimento/pacientes/busca` | `{ q }` | 200 `PacienteAgenda[]` |
| `POST /atendimento/pacientes` | `corpoPacienteRapido` | 201 `PacienteAgenda` |
| `GET /atendimento/pacientes/:id/agendamentos` | — | 200 `Agendamento[]`, os futuros, por `inicio` |
| `GET /atendimento/profissionais/:id/agenda` | `de`, `ate` (`YYYY-MM-DD`, `ate` exclusivo) | 200 `Agenda` |
| `GET /atendimento/profissionais/:id/expediente` | — | 200 `Configuracao` |
| `PUT /atendimento/profissionais/:id/expediente` | `corpoExpediente` | 200 `Configuracao` |
| `POST /atendimento/profissionais/:id/bloqueios` | `corpoBloqueio` | 201 `Bloqueio` |
| `DELETE /atendimento/bloqueios/:id` | — | 200 `{ ok: true }` |
| `POST /atendimento/agendamentos` | `corpoAgendamento` | 201 `Agendamento` |
| `POST /atendimento/agendamentos/:id/cancelar` | `corpoCancelamento` | 200 `{ ok: true }` |
| `POST /atendimento/agendamentos/:id/reagendar` | `corpoReagendamento` | 201 `Agendamento` (o novo) |

```ts
type ProfissionalAgenda = { id: string; nome: string; papel: string; cbo: string; especialidade: string; agendavel: boolean };
type PacienteAgenda = { id: string; nome: string; cpf: string };
type Intervalo = { diaSemana: number; inicio: string; fim: string };            // "08:00"
type Bloqueio = { id: string | null; inicio: string; fim: string; motivo: string | null };
type Agendamento = {
  id: string; inicio: string; fim: string;
  paciente: { id: string; nome: string };
  profissional: { id: string; nome: string; cbo: string; especialidade: string };
};
type Configuracao = { intervalos: Intervalo[]; bloqueios: Bloqueio[] };         // bloqueios com fim > agora
type Agenda = {
  agora: string; profissional: ProfissionalAgenda; intervalos: Intervalo[];
  bloqueios: Bloqueio[]; agendamentos: Agendamento[]; livres: string[];
};
```

`especialidade` é `cbo.descricao`. `fim` do agendamento é `inicio` + 30 minutos, calculado no `select`. Toda data e hora sai do SQL com `to_char(…, 'YYYY-MM-DD"T"HH24:MI')`: nunca deixar o `pg` converter `timestamp` em `Date`. `agora` é `now() at time zone 'America/Sao_Paulo'`, no mesmo formato.

### Pacientes — `services/api/src/atendimento/pacientes.ts`

**Busca.** É `POST` para o CPF não ir na URL. `q` que não é string: 400 `Busca inválida.` NFC e `trim`; menos de 3 caracteres: 400 `Digite ao menos 3 caracteres.`; mais de 200: 400 `Busca aceita no máximo 200 caracteres.` Se, tirando `.`, `-` e espaço, sobram só dígitos (3 ou mais), filtra o começo do CPF, `cpf like $1||'%'`. Senão filtra o nome por trecho, com a dobra e o escape de `\`, `%` e `_` de `unidade.service.ts:116-119`. Sempre `and situacao = 'ativo' and unidade_id = $unidade`, `order by nome, id limit 20`. Antes de responder, cada busca aceita grava `auditoria` com `ficha 'paciente_busca'`, `ficha_id` = unidade, `acao 'buscar'`, `campo 'resultados'` e `valor_novo` = quantidade. O termo não é gravado. Se a auditoria falhar, a busca falha.

**Próximas consultas.** Paciente ativo da unidade, senão 404 `Paciente não encontrado.` Devolve os `agendado` futuros com `unidade_id` do ator.

**Cadastro rápido.** Uma transação: insere `paciente` (`origem 'equipe'`, `situacao 'ativo'`, `unidade_id` do ator, `usuario_id` e os campos não pedidos nulos) e `auditoria` (`ficha 'paciente'`, `acao 'criar'`). O `insert` usa `on conflict (cpf) do nothing returning id`, porque a violação do índice escreveria o CPF no log do banco. Zero linhas: desfaz e consulta a ficha do CPF. Se é ativa e da unidade do ator, 409 `CPF já cadastrado na sua unidade.`; em qualquer outro caso, 409 `CPF já cadastrado. Peça à gestão para conferir a ficha e a unidade.` Antes de responder o 409, grava `auditoria` com `ficha 'paciente'`, `ficha_id` = unidade, `acao 'cadastro_recusado'`, `campo 'cpf'` e `valor_novo` `na_unidade` ou `fora`, sem o CPF

### Horários — `services/api/src/atendimento/horarios.ts`

Funções puras, sem banco, com aritmética em `Date.UTC`:

- `horariosDoExpediente(intervalos, de, ate): string[]` — todo início de 30 minutos em que o bloco cabe inteiro num intervalo do dia.
- `livres({ intervalos, bloqueios, ocupados, de, ate, agora }): string[]` — os de cima, menos os que cruzam um bloqueio (`inicio < b.fim && fim > b.inicio`), menos os ocupados, só com `inicio > agora`, em ordem.
- `motivoDeRecusa(inicio, { intervalos, bloqueios, agora })` — devolve `"passado" | "fora_do_expediente" | "bloqueado" | null`, usada ao marcar e reagendar.

### Agenda e configuração — `services/api/src/atendimento/agenda.ts`

**Rastro.** Nas gravações do módulo, a auditoria fica na mesma transação. As duas leituras que mostram consulta de paciente também auditam antes de responder, sem nome: a agenda, com `ficha 'agenda'`, `ficha_id` = profissional, `acao 'ler'`, `campo 'periodo'`, `valor_novo` = `de/ate`; e as próximas consultas, com `ficha 'paciente'`, `ficha_id` = paciente, `acao 'ler'`, `campo 'agendamentos'`.

**Lista de profissionais.** Os agendáveis da unidade **mais** os que têm consulta futura `agendado` com `unidade_id` do ator, mesmo se saíram da unidade ou foram bloqueados. Estes vêm com `agendavel: false`, para a equipe conseguir cancelar o que ficou. Ordem por nome, id. Esse conjunto é o "profissional visível"; fora dele, 404 `Profissional não encontrado.`

**Agenda.** `de` e `ate` são datas válidas, `de < ate`, no máximo 31 dias: senão 400 `Período inválido.` `bloqueios` são os que cruzam o período. `agendamentos` são os `agendado` do período com `unidade_id` do ator. Consulta do mesmo profissional em outra unidade entra em `bloqueios` como `{ id: null, inicio, fim, motivo: "Consulta em outra unidade" }`, sem paciente. `livres` é `[]` se `agendavel` é falso.

**Gravações.** Só para profissional agendável; visível e não agendável: 409 `Este profissional não atende mais nesta unidade.` Cada uma é uma transação que começa com

```sql
select pg_advisory_xact_lock(73, hashtext($1))  -- $1 = profissional_id
```

e relê o estado depois da trava.

Se a consulta que impede a gravação é de outra unidade, a mensagem é 409 `Há consulta marcada em outra unidade nesse período. Peça à unidade anterior para cancelar.`, sem dado do paciente.

- **Expediente** (`PUT` troca tudo): se algum `agendado` futuro do profissional, de qualquer unidade, fica fora dos intervalos novos, 409 `Há consulta marcada fora desse expediente. Cancele ou reagende antes.` Senão apaga e insere. Auditoria: `ficha 'expediente'`, `ficha_id` = profissional, `acao 'editar'`, `campo 'intervalos'`, valores anterior e novo em JSON.
- **Bloqueio**: `fim` não futuro, 400 `O bloqueio tem que terminar no futuro.` Se cruza um `agendado` futuro do profissional, 409 `Há consulta marcada nesse período. Cancele ou reagende antes.` Auditoria `ficha 'bloqueio'`, `acao 'criar'`.
- **Remover bloqueio**: apaga a linha se o profissional dela é agendável na unidade do ator; senão 404 `Bloqueio não encontrado.` Auditoria `acao 'excluir'`, `valor_anterior` = `inicio/fim`, sem o motivo.

### Agendamentos — `services/api/src/atendimento/agendamentos.ts`

**Marcar.** Na transação: trava; profissional agendável (senão 404 `Profissional não encontrado.`); paciente ativo da unidade (senão 404 `Paciente não encontrado.`); `motivoDeRecusa`; `insert`; auditoria `ficha 'agendamento'`, `acao 'criar'`, `campo 'inicio'`, `valor_novo` = início.

| Recusa | Resposta |
| --- | --- |
| `passado` | 400 `Escolha um horário futuro.` |
| `fora_do_expediente` | 409 `Fora do expediente do profissional.` |
| `bloqueado` | 409 `Horário bloqueado.` |
| `23505 agendamento_profissional_inicio_key` | 409 `Horário já ocupado. Escolha outro.` |
| `23505 agendamento_paciente_inicio_key` | 409 `O paciente já tem consulta neste horário.` |
| `40P01` (impasse entre dois reagendamentos cruzados) | 409 `A agenda mudou. Atualize e tente de novo.` |

**Repetir depois de resposta perdida.** Se o horário já está `agendado` para o **mesmo** paciente, profissional e unidade, `POST /atendimento/agendamentos` devolve 201 com a consulta que existe, sem gravar outra nem auditar de novo. A conferência é feita depois da trava e antes de `motivoDeRecusa`.

**Cancelar.** Acha por `id` e `unidade_id` do ator (senão 404 `Consulta não encontrada.`), trava pelo profissional, relê com `for update`. Já cancelada: 409 `Esta consulta já foi cancelada.` Início não futuro: 409 `Esta consulta já começou ou já passou.` Grava situação, motivo, data e autor. Auditoria `acao 'cancelar'`, `campo 'situacao'`, `agendado` → `cancelado`. O motivo fica só em `agendamento`, não na auditoria. Funciona para profissional não agendável.

**Reagendar.** Mesmas verificações do cancelar, mais: profissional agendável (senão 409 `Este profissional não atende mais nesta unidade.`), paciente ainda ativo (senão 404 `Paciente não encontrado.`) e `inicio` diferente do atual (senão 400 `Escolha um horário diferente do atual.`). Na mesma transação: cancela o antigo com motivo `Reagendado.` e insere o novo com `reagendado_de`, mesmo paciente, profissional e unidade. Qualquer recusa da tabela acima desfaz tudo. Se a antiga já está cancelada e a sucessora (`reagendado_de`) está `agendado` no mesmo `inicio` pedido, devolve 201 com a sucessora. Auditoria: `acao 'reagendar'` no antigo, `campo 'inicio'`, valor anterior e novo; `acao 'criar'` no novo.

Nenhum arquivo do módulo registra em log o termo da busca, corpo, CPF, nome ou motivo.

### Cliente — `packages/api-client/src/atendimento.ts`

Os tipos acima e uma função por rota, sobre `pedir`, que `profissionais.ts:82` passa a exportar. O `JSON.parse` da linha 102 ganha a proteção que `enviarFotoProfissional` já tem: corpo que não é JSON devolve `{ ok: false, status, mensagem: "A API ainda não respondeu." }` em vez de lançar. Funções: `listarProfissionaisDaUnidade`, `buscarPacientes`, `cadastrarPacienteRapido`, `listarConsultasDoPaciente`, `obterAgenda`, `obterExpediente`, `salvarExpediente`, `criarBloqueio`, `removerBloqueio`, `agendarConsulta`, `cancelarConsulta`, `reagendarConsulta`. Todas `(base, token, …)` e `Promise<Resposta<T>>`. `packages/api-client/src/index.ts` reexporta.

### App de atendimento — base

- `package.json`: acrescenta `@todasaude/api-client: workspace:*` e `@fullcalendar/core`, `@fullcalendar/react`, `@fullcalendar/timegrid`, `@fullcalendar/list`, todos em `6.1.22` exato. `pnpm-lock.yaml` acompanha. `next.config.ts` ganha `transpilePackages: ["@todasaude/api-client"]`, como a gestão.
- `app/layout.tsx` importa `app/globals.css` e deixa de ter o `div` de 640 px. O limite passa para o `<main className="estreito">` de `app/page.tsx` e de `app/entrar/page.tsx`.
- `app/globals.css`: CSS puro, sem Tailwind, com as variáveis de `apps/gestao/app/globals.css:87-97` e o `:focus-visible` de lá. Abaixo de 980 px as colunas empilham e a grade rola dentro do próprio contêiner, sem rolagem horizontal da página.
- `app/sessao.ts`: `lerToken`, `guardarToken`, `esquecerToken` (chave atual `todasaude.atendimento.token`), `urlDaApi`, `urlDaAutenticacao` e `sair(token)` → `DELETE /v1/sessoes/atual`, que depois esquece o token mesmo se a chamada falhar. E `sessaoAcabou(token)`: consulta `GET /v1/sessoes/atual` e só devolve `true` se a resposta for 401.
- `app/entrar/page.tsx`: depois do login, se `GET /eu` responde `tipo = "profissional"` e `situacao = "ativo"`, vai para `/agenda`. Outro tipo: `Esta estação é só para a equipe da unidade.` e esquece o token. `convite_pendente` troca o formulário por `Defina a sua senha`, com `Senha nova` e `Repita a senha nova`, e o botão `Salvar senha`. As duas têm que ser iguais: `As senhas não são iguais.` Envia `PUT /v1/senha` com a temporária que acabou de ser digitada, entra de novo com a nova, chama `GET /eu` (é ele que passa a conta a `ativo`, `services/api/src/eu.ts:14-44`) e, com `ativo` na resposta, segue para `/agenda`. Se a senha já trocou e um desses dois passos falhar, volta ao formulário de login com `Senha definida. Entre com a senha nova.` A senha só existe no estado do componente.
- `app/page.tsx`: link `Agenda` para `/agenda`.

### Tela `/agenda`

`app/agenda/page.tsx` é só a casca com o componente cliente `app/agenda/agenda.tsx`. Sem token vai para `/entrar`. Num 401 da API, a tela chama `sessaoAcabou`: `true` esquece o token e vai para `/entrar`; senão mantém tudo na tela e mostra `Não foi possível confirmar a sessão. Tente novamente.` É assim porque a API também responde 401 quando a autenticação está fora (`services/api/src/auth/autenticacao.ts:32-42`). 403 mostra a mensagem da API no lugar da tela, com `Sair`. Cabeçalho: `Agenda`, link `Configurar expediente`, botão `Sair`. Paciente, filtros e período vivem só no estado do componente: nada de paciente vai para URL, `sessionStorage` ou `localStorage`.

**`busca-paciente.tsx`** — campo `Buscar paciente`, `placeholder="Nome ou CPF"`, `autoComplete="off"`, `maxLength={200}`. A consulta sai 300 ms depois da última tecla, com 3 ou mais caracteres após `trim`. Resposta que não é a da última consulta é ignorada. Durante: `Buscando…`. Resultados em lista de botões com nome e CPF formatado `000.000.000-00`. A situação é anunciada em `aria-live="polite"`. Botão `Cadastrar Novo Paciente`.

**`cadastro-rapido.tsx`** — `<dialog>` com `showModal()`, campos Nome, CPF, Data de nascimento e Telefone. Salvar desabilita com `Salvando…`. Sucesso fecha e fixa o paciente. Erro aparece em `role="alert"` sem limpar os campos. Num 409, a tela busca o CPF digitado e, se vier uma ficha, oferece `Usar {nome}`; se não vier, fica só a mensagem.

**Cartão do paciente** — nome, CPF, `Próximas consultas` (data, hora, profissional e especialidade, ou `Nenhuma consulta marcada.`) e `Trocar Paciente`. Acionar uma consulta escolhe o profissional dela nos filtros e abre o modal de detalhes. A lista recarrega depois de marcar, cancelar e reagendar. `Trocar Paciente` limpa paciente, filtros, grade e reagendamento em andamento, e devolve o foco à busca.

**Filtros** — `Especialidade` (`Todas` e as distintas da lista) e `Profissional` (os da especialidade). Sem profissional: `Escolha um profissional para ver a agenda.` Trocar a especialidade limpa o profissional que não for dela. `agendavel: false` mostra `{nome} (não atende mais aqui)`.

**`grade.tsx`** — carregada com `next/dynamic` e `ssr: false`. `FullCalendar` com `timeGridPlugin` e `listPlugin`, locale `pt-br`, `timeZone="UTC"` (é como o texto de parede aparece igual em qualquer fuso do navegador), `now` = `agora` da API, `nowIndicator`, `allDaySlot={false}`, `slotDuration="00:30:00"`, `slotMinTime="00:00:00"`, `slotMaxTime="24:00:00"`, `scrollTime="07:00:00"`, `initialView="timeGridWeek"`, visões `timeGridWeek,timeGridDay,listWeek`, navegação `prev,today,next`, `businessHours` = `intervalos`. Antes de a primeira agenda chegar, `now` vem do relógio do navegador convertido para `America/Sao_Paulo` com `Intl`. `datesSet` pede a agenda do período. Uma resposta atrasada é ignorada. Falha mantém a grade anterior com `Não foi possível atualizar a agenda.` e `Tentar novamente`. Sem intervalos: `Este profissional ainda não tem expediente.` com o link para configurar.

**`eventos.ts`** — função pura `eventosDaAgenda(agenda)`: `livres` → título `Livre`, classe `livre`, `interactive: true`; `agendamentos` → título com o nome do paciente, classe `ocupado`, `interactive: true`; `bloqueios` → `Bloqueado` ou `Bloqueado: {motivo}`, classe `bloqueado`, `interactive: false`. Também aqui `formatarCpf` e `formatarMomento` (`seg., 04/01/2027, 09:00`).

**`modal-confirmacao.tsx`** — Paciente, Profissional, Especialidade, Data e hora em leitura; `Confirmar agendamento` e `Voltar`. Enquanto grava, botões desabilitados e Esc não fecha; ao terminar, com sucesso ou falha, eles voltam. Sem resposta (`status: 0`): recarrega a agenda e mostra `Não foi possível confirmar. Confira a agenda antes de tentar de novo.` 409: mensagem em `role="alert"` e o botão `Escolher outro horário`, que fecha e recarrega a agenda. Sucesso fecha, recarrega e anuncia `Consulta marcada.`

**`modal-detalhes.tsx`** — Paciente, Profissional, Especialidade, Data e hora. Com início futuro (contra `agora`): `Cancelar consulta` e `Reagendar`; este some se `agendavel` é falso. `Cancelar consulta` troca o conteúdo pelo campo obrigatório `Motivo do cancelamento`, com a dica `Não escreva informação de saúde.`, com `Confirmar cancelamento` (habilitado a partir de 3 caracteres) e `Voltar`.

**Reagendar** — fecha o modal e mostra a faixa `Reagendando a consulta de {paciente}, {momento}. Escolha um horário livre.` com `Desistir`. Enquanto a faixa existe, o profissional não muda e ocupado não abre detalhes. Acionar um livre abre o modal de confirmação com o paciente **da consulta**, `De` e `Para`, e o botão `Confirmar reagendamento`.

Todo modal tem título ligado por `aria-labelledby` e devolve o foco ao fechar; se o evento de origem sumiu, o foco vai para o título da grade.

### Tela `/agenda/expediente`

`app/agenda/expediente/page.tsx` e `expediente.tsx`: escolha do profissional (só `agendavel`), sete dias com intervalos (`Adicionar intervalo`, `Remover`, dois `<select>` de 30 em 30 minutos, de `00:00` a `23:30`) e `Salvar expediente`. Abaixo, os bloqueios vigentes e futuros, com `Remover` em dois passos, e o formulário Início, Fim e Motivo (opcional, com a dica `Ex.: férias, reunião. Não escreva motivo de saúde.`). Erros da API em `role="alert"`, sem perder o que foi digitado. Mesmas regras de sessão de `/agenda`.

## File Change Summary

| Arquivo | Mudança |
| --- | --- |
| `services/api/db/008_agenda.sql` | novo: tabelas, índices, `profissional.unidade_id` e colunas de `paciente` que passam a aceitar nulo |
| `services/api/src/texto.ts`, `src/profissionais/unidade.ts` | novos: dobra e vínculo com a unidade |
| `services/api/src/profissionais/{criar,profissionais.service}.ts` | gravam `unidade_id` |
| `services/autenticacao/src/aplicacao/contas.ts`, `adaptadores/http/sessoes.controller.ts` | troca da senha temporária |
| `services/autenticacao/test/senhas.spec.ts` | casos da troca |
| `services/api/src/atendimento/{equipe,esquemas,pacientes,horarios,agenda,agendamentos}.ts` | novos |
| `services/api/src/atendimento/atendimento.controller.ts` | novo: as 12 rotas |
| `services/api/src/app.module.ts` | registra o controller |
| `services/api/test/agenda.test.ts` | novo |
| `packages/contracts/src/agenda.ts` | novo |
| `packages/contracts/src/profissional.ts` | exporta `soDigitos`, `cpfValido` e `dataCalendario` |
| `packages/contracts/src/index.ts`, `packages/api-client/src/index.ts` | reexportam |
| `packages/api-client/src/atendimento.ts` | novo |
| `packages/api-client/src/profissionais.ts` | exporta `pedir` e protege o `JSON.parse` |
| `apps/atendimento/package.json`, `next.config.ts`, `pnpm-lock.yaml` | dependências e transpile |
| `apps/atendimento/app/{layout,page}.tsx`, `app/entrar/page.tsx` | largura, link, primeira senha e ida para `/agenda` |
| `apps/atendimento/app/{globals.css,sessao.ts}` | novos |
| `apps/atendimento/app/agenda/{page,agenda,busca-paciente,cadastro-rapido,grade,modal-confirmacao,modal-detalhes}.tsx`, `eventos.ts` | novos |
| `apps/atendimento/app/agenda/expediente/{page,expediente}.tsx` | novos |
| `apps/atendimento/test/agenda.test.ts` | novo |

Nenhum arquivo é removido. `apps/gestao` e `apps/paciente` não mudam.

## Migrations & compatibilidade

- `008_agenda.sql` acrescenta tabelas, índices e a coluna `profissional.unidade_id`, que preenche só onde o nome casa com uma única unidade, e afrouxa cinco `not null`. Não apaga nem reescreve dado existente. O código antigo continua funcionando depois dela.
- Entra num deploy só. A API aplica ao subir, com a trava `915002` que já existe.
- `paciente.email` e o endereço passam a poder ser nulos. Em `origin/dev`, quem lê essas colunas é só `GET /v1/eu/cadastro` (`services/api/src/cadastro/eu.controller.ts:57-61`), e só de paciente com usuário; o cadastro rápido não cria usuário.
- **Card #70, em andamento**: a branch dele tipa `email: string` ao ler `paciente` e cria `/pacientes` para a gestão. Esta spec não usa `/pacientes` nem toca naquela branch. Quem entrar depois acerta o tipo para `string | null`. O conflito de merge previsto é só em `packages/*/src/index.ts` e `app.module.ts`.
- Os testes **não** rodam no banco `todasaude` antes do merge: a migration aplicada lá não seria reaplicada se mudasse na revisão. Ver o plano de testes.

## Rollback

Reverter a PR. A 008 fica registrada em `schema_migracao` e, a partir do merge, é **imutável**: se a entrega voltar, o arquivo volta idêntico e qualquer correção entra em migration nova. Enquanto a PR estiver revertida, editar a ficha não atualiza `unidade_id`; antes de religar, uma migration nova tem que anular e recalcular o vínculo de quem tem texto diferente do nome da unidade ligada. As tabelas novas ficam sem uso e o código anterior não as lê. Não apagar `agendamento`: guarda consulta marcada. Se o cadastro rápido já criou ficha sem e-mail, as colunas continuam aceitando nulo; voltar ao `not null` exigiria inventar dado. Se a 008 falhar ao subir, a transação desfaz tudo e a API não sobe: reverter a PR devolve o serviço.

## Verificação pós-deploy

Bloqueante, no ambiente dev, depois de `./dev.sh sync`:

1. `select nome from schema_migracao where nome = '008_agenda.sql'` devolve uma linha, e `GET localhost:4010/health` responde `ok: true`.
2. `select count(*) from pg_indexes where indexname in ('agendamento_profissional_inicio_key','agendamento_paciente_inicio_key')` devolve 2.
3. `GET /atendimento/profissionais` com token de `gestao` responde 403; sem token, 401.
4. Depois do teste curto: `select profissional_id, inicio, count(*) from agendamento where situacao = 'agendado' group by 1, 2 having count(*) > 1` devolve zero linhas; e `select count(*) from agendamento n join agendamento a on a.id = n.reagendado_de where a.situacao <> 'cancelado'` devolve 0.
5. `select p.id, p.unidade, n.nome from profissional p join usuario u on u.id = p.usuario_id left join unidade n on n.id = p.unidade_id where u.situacao <> 'bloqueado' and (n.id is null or lower(btrim(n.nome)) <> lower(btrim(p.unidade)))` lista quem ainda não entra na agenda (`nome` nulo) e quem tem texto e vínculo diferentes. Quem faz a entrega roda a consulta e passa a lista à gestão, que corrige as fichas antes de liberar o uso. Não reprova o deploy.
6. `/cadastros/profissionais` e `/cadastros/unidades` na gestão continuam abrindo.

## Plano de testes

Nada daqui usa o banco `todasaude`, e o stack do `./dev.sh` não é parado nem recriado.

Testes da API, num banco próprio, criado e apagado por quem testa:

```bash
docker exec todasaude-postgres createdb -U todasaude todasaude_card73
DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73 node --test services/api/test/agenda.test.ts
docker exec todasaude-postgres dropdb -U todasaude todasaude_card73
```

`services/api/test/agenda.test.ts` segue `unidades.test.ts` (`portas` falsas, `migrar` no `before`, limpeza no `after`, contas com prefixo `teste-agenda-`). Para não aplicar a 008 por engano, o arquivo falha no `before` se `DATABASE_URL` não estiver definida ou se o nome do banco for `todasaude`.

| Critério | Casos |
| --- | --- |
| 1, 2 | 2 caracteres → 400; acha por nome sem acento e pelo começo do CPF com ponto; `%` não vira curinga; limite de 20; dígitos do meio do CPF não acham; a resposta só tem `id`, `nome` e `cpf`; a busca e as duas leituras de consulta gravam auditoria, sem termo nem nome; paciente inativo, de outra unidade e sem unidade não aparecem |
| 2 | em **cada** uma das 12 operações: sem token 401; `gestao`, cidadão, bloqueado e convite pendente 403; `unidade_id` nulo 403; renomear a unidade não tira o acesso nem troca a unidade; criar e editar profissional gravam o vínculo, e nome ambíguo ou inexistente grava nulo; a mudança do vínculo é auditada; `:id` de outra unidade e `:id` que não é uuid 404 |
| 3 | grava com unidade, origem, sem usuário, e-mail nulo e auditoria; dois pacientes sem e-mail convivem; CPF inválido 400; CPF da unidade e CPF de outra unidade dão 409 com a mensagem certa, sem segunda linha e com a recusa auditada sem o CPF |
| 4 | grava, relê e troca o expediente; sobreposição 400; lista vazia; expediente e bloqueio que atingem consulta futura 409 sem gravar, com a outra mensagem se ela é de outra unidade; remove bloqueio; auditoria |
| 5 | `horarios.ts`: bloco que não cabe, intervalo duplo, bloqueio parcial e de vários dias, passado, domingo, virada de mês e de ano; `GET agenda` com período de 32 dias 400; consulta em outra unidade vem como bloqueio sem paciente |
| 6 | marca; passado 400; fora do expediente, bloqueado, ocupado e paciente ocupado 409; duas marcações em paralelo (`Promise.allSettled`), pacientes diferentes, dão uma gravada e uma 409; repetir a mesma marcação devolve a mesma consulta, com uma linha só; marcação e bloqueio do mesmo horário em paralelo: só um grava |
| 7 | o agendamento da agenda traz paciente, profissional, CBO e especialidade, e não traz CPF |
| 8 | as próximas consultas trazem só as futuras `agendado` da unidade; sem motivo 400; cancela e o horário volta a `livres`; segunda vez 409; consulta passada 409; profissional bloqueado depois de marcar ainda aparece e deixa cancelar, mas não reagendar |
| 9 | reagenda: antigo cancelado, novo com `reagendado_de`; para horário ocupado 409 e o antigo segue `agendado`; mesmo horário 400; repetir o mesmo reagendamento devolve a sucessora; paciente inativado 404 |
| 10 | `services/autenticacao/test/senhas.spec.ts`: as cinco recusas, o sucesso com sessões encerradas e a segunda troca 409 |

Consulta passada nos testes é inserida direto por SQL.

`node --test apps/atendimento/test/agenda.test.ts`: `eventosDaAgenda` (três estados, título, classe e `interactive`), `formatarCpf` e `formatarMomento`.

Typecheck: `pnpm --filter @todasaude/api exec tsc --noEmit`, o mesmo em `@todasaude/autenticacao`, `@todasaude/atendimento` e `@todasaude/gestao`. Regressão, no banco próprio: nesta ordem, `services/api/test/profissionais.test.ts`, `profissionais-contrato.test.ts`, `profissionais-foto.test.ts` e `unidades.test.ts`, que exige o banco já migrado; e `pnpm --filter @todasaude/autenticacao test`. Medido hoje na base, em banco limpo: 16, 8, 6 e 11 casos da API e 5 da autenticação, todos verdes. `services/api/src/cadastro/cadastro.spec.ts` tem o banco `todasaude` fixo no código (linha 20) e por isso roda só depois do merge, no ambiente dev.

**Roteiro em tela (critério 11), antes do merge, na branch.** Três processos próprios, em portas livres, medidos nesta sessão:

```bash
docker exec todasaude-postgres createdb -U todasaude todasaude_card73
export DATABASE_URL=postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude_card73
export REDIS_URL=redis://127.0.0.1:6379/7 AUTENTICACAO_CHAVE=$(openssl rand -hex 16)
# 1. autenticação primeiro, com o banco ainda vazio: `db push` apagaria tabela que não é dela
(cd services/autenticacao && npx prisma generate && npx prisma db push --skip-generate && npx nest build)
(cd services/api && npx nest build)
(cd services/autenticacao && PORT=4120 node dist/src/main.js) &
until curl -sf localhost:4120/health; do sleep 1; done
# 2. API: aplica as migrations ao subir
(cd services/api && PORT=4110 AUTENTICACAO_URL=http://127.0.0.1:4120 S3_ENDPOINT=http://127.0.0.1:9010 S3_ACCESS_KEY=todasaude S3_SECRET_KEY=todasaude-minio node dist/main.js) &
# 3. tela
(cd apps/atendimento && NEXT_PUBLIC_API_URL=http://localhost:4110 NEXT_PUBLIC_AUTENTICACAO_URL=http://localhost:4120 npx next dev -p 3112) &
```

O `db push` só pode rodar contra `todasaude_card73`, nunca contra `todasaude`. O Chrome do roteiro abre com `--disable-web-security`, com perfil temporário e só nessas páginas, porque a lista de CORS da API só tem as portas do dev. Os processos escutam em todas as interfaces: rodar em rede confiável e encerrar ao terminar. No fim: encerrar os três processos, `dropdb` e apagar as chaves `sess*` da base Redis 7.

1. Com o token de `gestao` (`POST :4120/v1/sessoes`), criar em `POST :4110/unidades` a `UBS Centro` e em `POST :4110/profissionais` dois profissionais dela, um deles técnico de enfermagem (322205). Guardar a senha temporária.
2. Entrar em `http://localhost:3112/entrar` com a senha temporária, definir a nova e cair em `/agenda`.
3. Configurar segunda a sexta, 08:00–12:00 e 13:00–17:00, e um bloqueio de uma tarde.
4. Cadastrar um paciente fictício, trocar, buscar por nome e por CPF e fixar. Repetir o CPF e ver o 409 com `Usar {nome}`.
5. Semana, Dia, Lista, `‹`, `Hoje`, `›`. Marcar um livre por mouse e outro só por teclado.
6. Abrir duas abas no mesmo horário, com pacientes diferentes, e confirmar nas duas: a segunda mostra o 409.
7. Abrir a consulta pelo cartão do paciente, reagendar, conferir o horário antigo livre, e cancelar com motivo.
8. Repetir a tela em 900 px de largura.

Prints dos passos 2 a 8 são a evidência. Depois do merge e do `./dev.sh sync`, no ambiente dev, repetir só um teste curto: entrar, marcar e cancelar uma consulta de paciente fictício.

## Technical Decisions

- **Quem agenda é qualquer profissional ativo da unidade.** O card diz "a equipe". Técnico e auxiliar de enfermagem (322205 e 322230) estão no catálogo e entram com a própria conta. Quem trabalha no balcão sem CBO do catálogo **não** entra nesta entrega, e emprestar conta não é saída, porque a auditoria apontaria a pessoa errada: precisa de um card de acesso administrativo à agenda. O projeto já decidiu não inventar papel fora do catálogo (`ESPECIFICACAO-CADASTROS.md`, 4.2). Descartado: criar o papel `recepcao` aqui, que muda login, cadastro e CBO.
- **O acesso é pelo vínculo `profissional.unidade_id`, não pelo nome.** A migration e o salvar da ficha ligam só quando o nome casa com uma única unidade; sem vínculo, não entra. Descartado: comparar os nomes a cada pedido, porque renomear uma unidade derrubaria a equipe, e dar o nome antigo a outra abriria os pacientes dela. Fica para outro card: trocar o campo livre da gestão por um seletor.
- **A troca da senha temporária entra aqui, no mínimo.** Sem ela ninguém fica `ativo` fora do dev, e a #40 a deixou de fora. A regra já existe (`ESPECIFICACAO-CADASTROS.md`, 2 e 4.3: a pessoa define a senha e a conta passa a `ativo`). Descartado: troca de senha a qualquer momento, limite de tentativas e recuperação, que seguem com a #40 e o endurecimento do serviço.
- **Paciente sem unidade, inativo ou de outra unidade não aparece, e o CPF dele responde 409 com o próximo passo.** Ligar a ficha à unidade é edição na gestão: o código em andamento da #70 já tem o campo (`unidadeId` no contrato e no `PATCH`), mas o card não o promete, e isso tem que estar pronto antes de o autocadastro entrar em uso. Descartado: adotar a ficha ao digitar o CPF, porque entregaria dado de alguém que a unidade não atende.
- **O cadastro rápido não grava profissional responsável.** A regra de `cadastro-equipe` pressupõe quem cuida criando a ficha; aqui quem cria está marcando para outro, e a coluna não existe. Fica com a #19.
- **Toda busca de paciente deixa rastro, com autor, unidade e quantidade, e o CPF casa só pelo começo.** Descartado: gravar o termo, que repetiria o dado pessoal na auditoria; e limite de taxa, porque a equipe já pode ler os pacientes da própria unidade e o rastro é o controle desta entrega.
- **Expediente e bloqueio são configurados no app de atendimento por qualquer um da equipe da unidade**, com auditoria. Descartado: só o próprio profissional (a recepção depende de ajustar a agenda dos outros) e a gestão (o fluxo mora no atendimento).
- **Horário fixo de 30 minutos**, como a grade de origem. Deixa a unicidade com um índice comum. Descartado: duração livre com `exclude using gist`, que pede extensão nova.
- **`timestamp` sem fuso, hora de parede.** Consulta às 9h é às 9h. Descartado: `timestamptz`, que faria a hora mudar com o fuso do navegador ou com a volta do horário de verão.
- **Índice único e trava por profissional.** O índice barra a dupla marcação mesmo com erro de código; a trava cobre o que ele não vê, como bloqueio contra marcação. Descartado: reserva temporária em duas etapas (`reserve` + `confirm`) com Redis, da origem, porque o card dispensa.
- **Reagendar cria linha nova e cancela a antiga**, no mesmo profissional. Para trocar de profissional, cancela e marca. Descartado: mudar `inicio` na mesma linha, que apaga o histórico.
- **`paciente` aceita e-mail e endereço nulos.** Descartado: gravar texto vazio, porque `email` é único e o segundo cadastro falharia; e pedir esses campos, porque o card fixa quatro.
- **FullCalendar 6.1.22 exato.** Descartado: a 7, que não tem `timegrid` e `list` publicados na mesma versão; e grade manual.
- **Horário livre é evento acionável**, não seleção de área, para funcionar por teclado.
- **CPF inteiro no resultado da busca**, porque o card pede e a recepção confere com o documento. Fica fora da agenda e dos detalhes. A busca é `POST`, diferente do `GET` da #43, porque aqui o termo é dado de paciente.
- **Repetir a mesma marcação devolve a consulta que existe**, para uma resposta perdida não virar consulta em dobro. Descartado: chave de idempotência no cabeçalho, porque profissional, horário e paciente já identificam o pedido.
- **O roteiro em tela roda antes do merge, em processos próprios.** O `AMBIENTE-DEV.md` proíbe subir o stack Docker de um worktree, porque os composes montariam o código errado; estes processos não usam os composes. Descartado: só validar depois do merge.
- **Uma entrega só.** Cabe em até 8 tasks; não é épico.

Fora do escopo, além do card: acesso de quem não tem CBO do catálogo; seletor de unidade na gestão; vincular paciente sem unidade (#70); editar ou inativar paciente no atendimento (#19, #20); falta, encaixe e lista de espera; mostrar a consulta marcada no app do paciente; profissional responsável na ficha.

**Condições antes de qualquer dado real.** São anteriores a este card e ficam fora dele, mas passam a proteger nome, CPF e consulta. O dev não recebe dado real enquanto existirem:

- a conta `gestao`/`gestao`, semeada em todo ambiente (`services/autenticacao/src/adaptadores/prisma/semear.ts`);
- `RECUPERACAO_DIRETA`, que troca a senha de qualquer conta só com o login e não tem trava de ambiente;
- login sem limite de tentativas;
- as portas `4010`, `4020`, `5432` e `6379` abertas em todas as interfaces; a do Redis, sem senha, expõe os tokens de sessão.

## Coding Standards

- TypeScript estrito, nomes e mensagens em pt-BR, sem comentário que repita o código.
- Serviço em função com `deps` explícitas e `ErroHttp`; o controller só traduz. SQL com parâmetros; interpolar apenas nome de coluna constante.
- Import relativo com extensão `.ts` na API e em `contracts`; sem extensão em `api-client`, como está hoje.
- Transação com `begin`/`commit`, `rollback` no `catch` e `release` no `finally`, como em `unidade.service.ts`.
- Nenhuma dependência além das citadas. Dado de teste é fictício.

## Pareceres do painel

A config do painel deste workspace escala três papéis para `spec-feature`: `produto`, `arquiteto` e `seguranca`. Os papéis `qa` e `dev-dominio` não rodaram.

### Rodada 1 — `spec-feature-f9b0f4662bdc-20261217T160313`, executor Claude, três pareceres `ok`

| Papel | Achado | Severidade | Destino |
| --- | --- | --- | --- |
| produto | 1. Quem está no balcão sem CBO não entra | alta | Aplicado em parte: o limite está escrito em Technical Decisions e no fora do escopo. O papel novo não entra, porque o card diz "a equipe" e o catálogo é fechado |
| produto | 2. Fora do dev ninguém fica ativo, e a #40 não cobre | alta | Aplicado: critério 10 e `PUT /v1/senha` |
| produto | 3. Autocadastrado sem saída | média | Aplicado na mensagem, com próximo passo. A vinculação fica na edição da #70 |
| produto | 4. Não dá para achar a consulta do paciente | média | Aplicado: `Próximas consultas` no cartão e rota própria |
| produto | 5. Unidade em texto livre | média | Aplicado: vínculo por id e a lista de quem falta corrigir na verificação pós-deploy. O seletor fica para outro card |
| produto | 6. Prova em tela só depois do merge | média | Aplicado: roteiro na branch, com processos próprios, medido |
| produto | 7. Profissional responsável | baixa | Aplicado: decisão registrada |
| arquiteto | 1. Renomear a unidade derruba a equipe | média | Aplicado: `profissional.unidade_id` |
| arquiteto | 2. Resposta perdida induz consulta em dobro | média | Aplicado em marcar, reagendar e na tela |
| arquiteto | 3. `pedir` lança com corpo que não é JSON | média | Aplicado |
| arquiteto | 4. 008 registrada depois do rollback | baixa | Aplicado em Rollback |
| arquiteto | 5. Consulta de outra unidade trava o expediente | baixa | Aplicado: mensagem própria |
| arquiteto | 6. Busca sem índice | baixa | Aplicado: índice parcial em `paciente (unidade_id)` |
| seguranca | 1. Enumerar CPF sem rastro | média | Aplicado: auditoria por busca, CPF só pelo começo, lista só com nome e CPF. Limite de taxa não aplicado, com o motivo em Technical Decisions |
| seguranca | 2. CPF no log do PostgreSQL | média | Aplicado: `on conflict do nothing`, medido |
| seguranca | 3. Fronteira por nome editável | média | Aplicado: `profissional.unidade_id` |
| seguranca | 4. Portas do dev abertas | média | Não aplicado aqui: é condição anterior e mexe nos composes de todas as frentes. Está no fora do escopo, com a regra de não pôr dado real no dev |
| seguranca | 5. Motivo do cancelamento sem aviso | baixa | Aplicado |
| seguranca | 6. CPF na URL | baixa | Aplicado: a busca é `POST` |

### Rodada 2 — `spec-feature-ee9a2bbf138e-20261217T160910`, executor Claude, três pareceres `ok`, nenhum achado alto

| Papel | Achado | Severidade | Destino |
| --- | --- | --- | --- |
| arquiteto | 1. Vínculo e texto podem divergir sem ninguém ver | média | Aplicado: auditoria do vínculo, consulta 5 e procedimento |
| arquiteto | 2. Reverter e religar deixa vínculo velho | média | Aplicado em Rollback |
| arquiteto | 3. Autenticação fora vira 401 e derruba a tela | média | Aplicado na tela, com `sessaoAcabou`. A porta compartilhada não muda |
| arquiteto | 4. `db push` corre junto com as migrations | média | Aplicado: passos em ordem e espera do `/health` |
| arquiteto | 5. Regressão incompleta | baixa | Aplicado; `cadastro.spec.ts` só depois do merge, com o motivo |
| produto | 1. A gestão corrige a unidade às cegas | média | Aplicado em parte: está dito quem roda a lista e quem corrige. O aviso e o seletor na gestão ficam para outro card |
| produto | 2. A #70 não promete a unidade do paciente | média | Aplicado: dependência escrita, com o que existe na branch |
| produto | 3. Card do balcão sem CBO não existe | média | Não aplicado aqui: abrir card é decisão de quem pediu. Segue no resumo da entrega desta spec |
| produto | 4. Falta o `GET /eu` depois da primeira senha | média | Aplicado |
| seguranca | 1. Conta `gestao`/`gestao` semeada | média | Registrado como condição antes de dado real |
| seguranca | 2. `RECUPERACAO_DIRETA` e login sem limite | média | Registrado como condição antes de dado real |
| seguranca | 3. 409 do cadastro sem rastro | média | Aplicado |
| seguranca | 4. Mudança de vínculo sem auditoria | média | Aplicado |
| seguranca | 5. Leitura da agenda sem rastro | média | Aplicado nas duas leituras |
| seguranca | 6. Falha da auditoria | baixa | Aplicado |
| seguranca | 7. Roteiro com credencial conhecida | baixa | Aplicado: chave aleatória, perfil temporário, rede confiável |
| seguranca | 8. Faltou o Redis nas portas | baixa | Aplicado |

Os dois achados altos da rodada 1 não voltaram como altos, e nenhum papel contestou outro. O texto que aplica a rodada 2 não passou por uma terceira.
