create table cbo (
  codigo text primary key,
  descricao text not null
);

alter table usuario
  add column if not exists criado_em timestamptz not null default now();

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

alter table auditoria add column if not exists valor_anterior text;
alter table auditoria add column if not exists valor_novo text;

do $$
begin
  if to_regclass('public.schema_migrations') is not null then
    if (select count(*) from schema_migrations) <> 0 then
      raise exception 'schema_migrations não está vazia';
    end if;
    drop table schema_migrations;
  end if;
end $$;
