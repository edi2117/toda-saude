do $$
begin
  if exists (
    select 1 from usuario
    where perfil = 'gestor' and situacao <> 'bloqueado'
  ) then
    raise exception 'Ainda há gestor que não está bloqueado.';
  end if;
end $$;

alter table paciente drop constraint if exists paciente_usuario_cliente_fkey;
alter table profissional drop constraint if exists profissional_usuario_cliente_fkey;
alter table paciente drop constraint if exists paciente_unidade_cliente_fkey;

drop index if exists idx_usuario_cliente_id;
drop index if exists idx_paciente_cliente_id;
drop index if exists idx_profissional_cliente_id;
drop index if exists idx_unidade_cliente_id;
drop index if exists idx_campanha_cliente_id;

alter table usuario drop constraint if exists usuario_cliente_perfil_check;
alter table usuario drop constraint if exists usuario_id_cliente_id_key;
alter table unidade drop constraint if exists unidade_id_cliente_id_key;

alter table usuario drop column if exists cliente_id;
alter table paciente drop column if exists cliente_id;
alter table profissional drop column if exists cliente_id;
alter table unidade drop column if exists cliente_id;
alter table campanha drop column if exists cliente_id;

drop table if exists cliente;

alter table usuario alter column perfil drop not null;

delete from schema_migracao where nome = '010_cliente.sql';
