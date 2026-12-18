-- Número e UF do conselho passam a ser opcionais para quem não é de CBO clínico.
-- A unicidade só vale quando há número, para dois cadastros sem número não colidirem.
alter table profissional drop constraint profissional_conselho_uf_conselho_numero_conselho_key;
create unique index profissional_conselho_uf_conselho_numero_conselho_key
  on profissional (conselho, uf_conselho, numero_conselho)
  where numero_conselho <> '';
