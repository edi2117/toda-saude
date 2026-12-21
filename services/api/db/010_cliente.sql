-- 008_usuario_perfil.sql aqui é marcador: o arquivo de services/api/migrations/ não foi lido pelo migrador.

alter table usuario
  add column if not exists motivo_inativacao text,
  add column if not exists inativado_em timestamptz,
  add column if not exists inativado_por uuid references usuario (id);

alter table usuario
  drop constraint if exists usuario_tipo_check,
  add constraint usuario_tipo_check
    check (tipo in ('cidadao', 'profissional', 'administrador', 'gestor'));

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'usuario'
      and column_name = 'perfil'
  ) then
    alter table usuario
      add column perfil text not null
        default 'paciente'
        check (perfil in ('paciente', 'profissional', 'admin', 'gestor'));

    update usuario
    set perfil = case tipo
      when 'cidadao' then 'paciente'
      when 'profissional' then 'profissional'
      when 'administrador' then 'admin'
      when 'gestor' then 'gestor'
    end
    where perfil = 'paciente' and tipo is not null;

    alter table usuario alter column perfil drop default;

    create index if not exists idx_usuario_perfil_situacao
      on usuario (perfil, situacao);
  end if;
end $$;

insert into schema_migracao (nome) values ('008_usuario_perfil.sql')
on conflict (nome) do nothing;

update usuario
set perfil = case tipo
  when 'cidadao' then 'paciente'
  when 'profissional' then 'profissional'
  when 'administrador' then 'admin'
  when 'gestor' then 'gestor'
end
where perfil is null;

alter table usuario alter column perfil set not null;

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'usuario'
      and column_name = 'perfil'
  ) then
    raise exception 'Coluna perfil ausente.';
  end if;
end $$;

create table cliente (
  id uuid primary key,
  nome text not null,
  tipo text not null,
  endereco text,
  telefone text,
  email text,
  foto_chave text,
  criado_em timestamptz not null default now(),
  check (char_length(nome) between 1 and 120),
  check (tipo in ('municipio', 'condominio', 'empresa', 'associacao')),
  check (endereco is null or char_length(endereco) between 1 and 200),
  check (telefone is null or char_length(telefone) between 1 and 30),
  check (email is null or char_length(email) between 1 and 120)
);

insert into cliente (id, nome, tipo, endereco, telefone, email, foto_chave)
values (
  '95c1e000-0000-4000-8000-000000000095',
  'Município de São Paulo',
  'municipio',
  null,
  null,
  null,
  null
);

alter table usuario
  add column if not exists cliente_id uuid references cliente (id);
alter table paciente
  add column if not exists cliente_id uuid references cliente (id);
alter table profissional
  add column if not exists cliente_id uuid references cliente (id);
alter table unidade
  add column if not exists cliente_id uuid references cliente (id);
alter table campanha
  add column if not exists cliente_id uuid references cliente (id);

do $$
declare
  fichas integer;
begin
  select
    (select count(*) from paciente p join usuario u on u.id = p.usuario_id where u.perfil = 'admin')
    + (select count(*) from profissional p join usuario u on u.id = p.usuario_id where u.perfil = 'admin')
  into fichas;
  if fichas > 0 then
    raise exception 'Ficha ligada a administrador.';
  end if;
end $$;

update usuario
set cliente_id = '95c1e000-0000-4000-8000-000000000095'
where perfil <> 'admin';

update paciente p
set cliente_id = u.cliente_id
from usuario u
where p.usuario_id = u.id;

update profissional p
set cliente_id = u.cliente_id
from usuario u
where p.usuario_id = u.id;

update paciente
set cliente_id = '95c1e000-0000-4000-8000-000000000095'
where cliente_id is null;

update profissional
set cliente_id = '95c1e000-0000-4000-8000-000000000095'
where cliente_id is null;

update unidade
set cliente_id = '95c1e000-0000-4000-8000-000000000095'
where cliente_id is null;

update campanha
set cliente_id = '95c1e000-0000-4000-8000-000000000095'
where cliente_id is null;

alter table paciente alter column cliente_id set not null;
alter table profissional alter column cliente_id set not null;
alter table unidade alter column cliente_id set not null;
alter table campanha alter column cliente_id set not null;

alter table usuario
  add constraint usuario_cliente_perfil_check
  check (
    (perfil = 'admin' and cliente_id is null)
    or (perfil <> 'admin' and cliente_id is not null)
  );

alter table usuario
  add constraint usuario_id_cliente_id_key unique (id, cliente_id);
alter table unidade
  add constraint unidade_id_cliente_id_key unique (id, cliente_id);

do $$
declare
  orfaos integer;
begin
  select count(*) into orfaos
  from paciente p
  where p.unidade_id is not null
    and not exists (select 1 from unidade u where u.id = p.unidade_id);
  if orfaos > 0 then
    raise exception 'Paciente com unidade inexistente.';
  end if;
end $$;

alter table paciente
  add constraint paciente_usuario_cliente_fkey
  foreign key (usuario_id, cliente_id)
  references usuario (id, cliente_id)
  deferrable initially immediate;

alter table profissional
  add constraint profissional_usuario_cliente_fkey
  foreign key (usuario_id, cliente_id)
  references usuario (id, cliente_id)
  deferrable initially immediate;

alter table paciente
  add constraint paciente_unidade_cliente_fkey
  foreign key (unidade_id, cliente_id)
  references unidade (id, cliente_id)
  deferrable initially immediate;

create index if not exists idx_usuario_cliente_id on usuario (cliente_id);
create index if not exists idx_paciente_cliente_id on paciente (cliente_id);
create index if not exists idx_profissional_cliente_id on profissional (cliente_id);
create index if not exists idx_unidade_cliente_id on unidade (cliente_id);
create index if not exists idx_campanha_cliente_id on campanha (cliente_id);
