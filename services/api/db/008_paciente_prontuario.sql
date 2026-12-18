alter table paciente
  add column if not exists sexo text check (sexo is null or sexo in ('feminino', 'masculino', 'outro')),
  add column if not exists cep text check (cep is null or cep ~ '^[0-9]{8}$'),
  add column if not exists complemento text,
  add column if not exists uf text check (uf is null or char_length(uf) = 2),
  add column if not exists criado_em timestamptz not null default now();

create table if not exists paciente_convenio (
  id uuid primary key,
  paciente_id uuid not null unique references paciente (id) on delete cascade,
  plano text not null check (char_length(plano) between 1 and 120),
  numero_carteira text not null check (char_length(numero_carteira) between 3 and 60),
  titular text check (titular is null or char_length(titular) between 1 and 120),
  validade date,
  ativo boolean not null default true,
  atualizado_em timestamptz not null default now()
);

create table if not exists paciente_sinal_vital (
  id uuid primary key,
  paciente_id uuid not null references paciente (id) on delete cascade,
  pressao_sistolica integer not null check (pressao_sistolica between 40 and 300),
  pressao_diastolica integer not null check (pressao_diastolica between 20 and 200),
  frequencia_cardiaca integer not null check (frequencia_cardiaca between 20 and 260),
  temperatura numeric(4, 1) not null check (temperatura between 30.0 and 45.0),
  spo2 integer not null check (spo2 between 50 and 100),
  peso numeric(5, 1) not null check (peso between 1.0 and 400.0),
  altura numeric(5, 1) check (altura is null or altura between 30.0 and 260.0),
  frequencia_respiratoria integer check (frequencia_respiratoria is null or frequencia_respiratoria between 4 and 80),
  medido_em date not null,
  criado_em timestamptz not null default now()
);

create index if not exists idx_paciente_sinal_vital_paciente_data
  on paciente_sinal_vital (paciente_id, medido_em desc);

create table if not exists paciente_registro_clinico (
  id uuid primary key,
  paciente_id uuid not null references paciente (id) on delete cascade,
  tipo text not null check (tipo in ('consulta', 'cirurgia', 'exame', 'emergencia')),
  condicao text check (condicao is null or char_length(condicao) between 1 and 160),
  descricao text not null check (char_length(descricao) between 1 and 1000),
  profissional text not null check (char_length(profissional) between 1 and 160),
  data_evento date not null,
  criado_em timestamptz not null default now()
);

create index if not exists idx_paciente_registro_clinico_paciente_data
  on paciente_registro_clinico (paciente_id, data_evento desc);

create table if not exists paciente_medicamento (
  id uuid primary key,
  paciente_id uuid not null references paciente (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 160),
  dosagem text not null check (char_length(dosagem) between 1 and 80),
  frequencia text not null check (char_length(frequencia) between 1 and 120),
  inicio date not null,
  fim date,
  prescritor text not null check (char_length(prescritor) between 1 and 160),
  criado_em timestamptz not null default now()
);

create index if not exists idx_paciente_medicamento_paciente
  on paciente_medicamento (paciente_id, inicio desc);

create table if not exists paciente_alergia (
  id uuid primary key,
  paciente_id uuid not null references paciente (id) on delete cascade,
  alergeno text not null check (char_length(alergeno) between 1 and 160),
  reacao text not null check (char_length(reacao) between 1 and 240),
  severidade text not null check (severidade in ('leve', 'moderada', 'grave')),
  criado_em timestamptz not null default now()
);

create index if not exists idx_paciente_alergia_paciente
  on paciente_alergia (paciente_id);

create table if not exists paciente_historico_familiar (
  id uuid primary key,
  paciente_id uuid not null references paciente (id) on delete cascade,
  parentesco text not null check (char_length(parentesco) between 1 and 80),
  condicao text not null check (char_length(condicao) between 1 and 160),
  observacoes text check (observacoes is null or char_length(observacoes) <= 500),
  criado_em timestamptz not null default now()
);

create index if not exists idx_paciente_historico_familiar_paciente
  on paciente_historico_familiar (paciente_id);

create table if not exists paciente_procedimento (
  id uuid primary key,
  paciente_id uuid not null references paciente (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 160),
  descricao text not null check (char_length(descricao) between 1 and 500),
  data_procedimento date not null,
  criado_em timestamptz not null default now()
);

create index if not exists idx_paciente_procedimento_paciente_data
  on paciente_procedimento (paciente_id, data_procedimento desc);
