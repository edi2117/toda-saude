create table unidade (
  id uuid primary key,
  nome text not null,
  endereco text not null,
  telefone text not null,
  email text not null,
  horario_de_funcionamento text not null,
  responsavel text,
  foto_chave text,
  criado_em timestamptz not null default now(),
  check (char_length(nome) between 1 and 120),
  check (char_length(endereco) between 1 and 200),
  check (char_length(telefone) between 1 and 30),
  check (char_length(email) between 1 and 120),
  check (char_length(horario_de_funcionamento) between 1 and 120),
  check (char_length(responsavel) between 1 and 120),
  unique (email)
);
