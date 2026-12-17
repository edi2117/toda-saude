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
