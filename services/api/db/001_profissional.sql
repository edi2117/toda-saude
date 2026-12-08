create table cbo (
  codigo text primary key,
  descricao text not null
);

create table usuario (
  id uuid primary key,
  keycloak_id text not null unique,
  email text not null unique,
  nome text not null,
  tipo text not null check (tipo in ('cidadao', 'profissional', 'administrador')),
  situacao text not null check (situacao in ('convite_pendente', 'ativo', 'bloqueado')),
  criado_em timestamptz not null default now()
);

create table profissional (
  id uuid primary key,
  usuario_id uuid not null unique references usuario (id),
  cbo text not null references cbo (codigo),
  papel text not null check (papel in ('medicina', 'enfermagem', 'odontologia', 'apoio')),
  conselho text not null check (conselho in ('CRM', 'COREN', 'CRO', 'CREFITO', 'CRFa', 'CRP', 'CRN')),
  numero_conselho text not null,
  uf_conselho text not null,
  unidade text not null,
  equipe text not null,
  microarea text not null,
  unique (conselho, uf_conselho, numero_conselho)
);

create table auditoria (
  id uuid primary key,
  ator_usuario_id uuid not null references usuario (id),
  em timestamptz not null default now(),
  ficha text not null,
  ficha_id uuid not null,
  campo text not null,
  valor_anterior text,
  valor_novo text
);
