create table if not exists agendamento_slot (
  id uuid primary key,
  cliente_id uuid not null references cliente(id),
  unidade_id uuid not null references unidade(id),
  especialidade text not null check (length(trim(especialidade)) > 0),
  data date not null,
  horario text not null check (horario ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duracao_min integer not null default 30 check (duracao_min in (15, 20, 30, 45, 60)),
  medico_id uuid references profissional(id),
  paciente_id uuid references paciente(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (unidade_id, especialidade, data, horario)
);

create index if not exists idx_agendamento_slot_contexto
  on agendamento_slot (cliente_id, unidade_id, especialidade, data, horario);

create index if not exists idx_agendamento_slot_medico
  on agendamento_slot (medico_id)
  where medico_id is not null;

create index if not exists idx_agendamento_slot_paciente
  on agendamento_slot (paciente_id)
  where paciente_id is not null;
