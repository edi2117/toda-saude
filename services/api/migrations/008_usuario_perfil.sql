-- Migration 008: adiciona perfil e colunas de inativação à tabela usuario

-- 1. Adiciona coluna perfil com check constraint
alter table usuario
  add column if not exists perfil text not null
    default 'paciente'
    check (perfil in ('paciente', 'profissional', 'admin', 'gestor'));

-- 2. Adiciona colunas de inativação
alter table usuario
  add column if not exists motivo_inativacao text,
  add column if not exists inativado_em timestamptz,
  add column if not exists inativado_por uuid references usuario (id);

-- 3. Extende check do tipo para incluir gestor (legacy)
alter table usuario
  drop constraint if exists usuario_tipo_check,
  add constraint usuario_tipo_check
    check (tipo in ('cidadao', 'profissional', 'administrador', 'gestor'));

-- 4. Backfill do perfil baseado no tipo legado
update usuario
set perfil = case tipo
  when 'cidadao' then 'paciente'
  when 'profissional' then 'profissional'
  when 'administrador' then 'admin'
  else 'paciente'
end
where perfil = 'paciente' and tipo is not null;

-- 5. Remove default temporário (agora que o backfill rodou)
alter table usuario alter column perfil drop default;

-- 6. Índice para consultas por perfil e situação
create index if not exists idx_usuario_perfil_situacao
  on usuario (perfil, situacao);

-- 7. Registra migração aplicada
insert into schema_migracao (nome) values ('008_usuario_perfil.sql')
on conflict (nome) do nothing;