create table pedido_senha (
  id uuid primary key,
  usuario_id uuid not null references usuario (id),
  situacao text not null check (situacao in ('aberto', 'aprovado', 'suspeito', 'concluido')),
  aberto_em timestamptz not null default now(),
  ultimo_pedido_em timestamptz not null default now(),
  vezes integer not null default 1 check (vezes >= 1),
  primeira_origem text,
  ultima_origem text,
  conferencia text check (conferencia is null or char_length(conferencia) between 3 and 200),
  decidido_por uuid references usuario (id),
  decidido_em timestamptz,
  concluido_em timestamptz,
  senha_incerta_em timestamptz
);

create unique index pedido_senha_um_em_curso
  on pedido_senha (usuario_id)
  where situacao in ('aberto', 'aprovado');

create index pedido_senha_usuario on pedido_senha (usuario_id);

create index pedido_senha_origem_a_limpar
  on pedido_senha (ultimo_pedido_em)
  where primeira_origem is not null or ultima_origem is not null;

create table tentativa_senha (
  id uuid primary key,
  origem text not null,
  quando timestamptz not null default now()
);

create index tentativa_senha_origem_quando on tentativa_senha (origem, quando);
create index tentativa_senha_quando on tentativa_senha (quando);
