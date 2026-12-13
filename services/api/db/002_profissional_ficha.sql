alter table profissional
  add column cpf text,
  add column cns text,
  add column nascimento date,
  add column sexo text,
  add column cor text,
  add column etnia text,
  add column naturalidade text,
  add column nacionalidade text,
  add column escolaridade text,
  add column telefone text,
  add column cep text,
  add column logradouro text,
  add column numero text,
  add column complemento text,
  add column bairro text,
  add column municipio text,
  add column uf text,
  add column cnes text,
  add column cnpj text,
  add column tipo_vinculo text,
  add column carga_horaria integer;

alter table profissional drop constraint profissional_conselho_check;
alter table profissional add constraint profissional_conselho_check
  check (conselho in ('CRM', 'COREN', 'CRO', 'CREFITO', 'CRFa', 'CRP', 'CRN', 'CRF'));

alter table profissional add constraint profissional_cpf_check check (cpf is null or cpf ~ '^[0-9]{11}$');
alter table profissional add constraint profissional_cns_check check (cns is null or cns ~ '^[0-9]{15}$');
alter table profissional add constraint profissional_telefone_check check (telefone is null or telefone ~ '^[0-9]{10,11}$');
alter table profissional add constraint profissional_cep_check check (cep is null or cep ~ '^[0-9]{8}$');
alter table profissional add constraint profissional_cnes_check check (cnes is null or cnes ~ '^[0-9]{7}$');
alter table profissional add constraint profissional_cnpj_check check (cnpj is null or cnpj ~ '^[0-9]{14}$');
alter table profissional add constraint profissional_sexo_check check (sexo is null or sexo in ('feminino', 'masculino'));
alter table profissional add constraint profissional_cor_check check (cor is null or cor in ('branca', 'preta', 'parda', 'amarela', 'indigena'));
alter table profissional add constraint profissional_escolaridade_check check (
  escolaridade is null or escolaridade in (
    'fundamental_incompleto', 'fundamental_completo', 'medio_incompleto', 'medio_completo',
    'superior_incompleto', 'superior_completo', 'especializacao', 'mestrado', 'doutorado'
  )
);
alter table profissional add constraint profissional_tipo_vinculo_check check (
  tipo_vinculo is null or tipo_vinculo in ('autonomo', 'clt', 'socio', 'cooperado', 'estatutario', 'residente')
);
alter table profissional add constraint profissional_uf_check check (
  uf is null or uf in (
    'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT',
    'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'
  )
);
alter table profissional add constraint profissional_carga_horaria_check check (
  carga_horaria is null or carga_horaria between 0 and 66
);

alter table profissional add constraint profissional_cpf_key unique (cpf);
alter table profissional add constraint profissional_cns_key unique (cns);
