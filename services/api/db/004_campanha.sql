create table campanha (
  id uuid primary key,
  titulo text not null,
  subtitulo text not null,
  descricao text not null,
  inicio date not null,
  fim date not null,
  exibir_na_web boolean not null,
  imagem_chave text,
  check (fim > inicio),
  check (char_length(titulo) between 1 and 120),
  check (char_length(subtitulo) between 1 and 160),
  check (char_length(descricao) between 1 and 4000),
  check (not exibir_na_web or imagem_chave is not null)
);
