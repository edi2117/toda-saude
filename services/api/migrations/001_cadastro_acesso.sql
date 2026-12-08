CREATE TABLE IF NOT EXISTS schema_migracao (
  nome text PRIMARY KEY,
  aplicada_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS usuario (
  id uuid PRIMARY KEY,
  keycloak_id text NOT NULL UNIQUE,
  email text NOT NULL UNIQUE,
  nome text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('cidadao', 'profissional', 'administrador')),
  situacao text NOT NULL CHECK (situacao IN ('convite_pendente', 'ativo', 'bloqueado'))
);

CREATE TABLE IF NOT EXISTS paciente (
  id uuid PRIMARY KEY,
  usuario_id uuid UNIQUE REFERENCES usuario (id),
  nome text NOT NULL,
  nascimento date NOT NULL,
  cpf text NOT NULL UNIQUE,
  telefone text NOT NULL,
  email text NOT NULL UNIQUE,
  logradouro text NOT NULL,
  numero text NOT NULL,
  bairro text NOT NULL,
  municipio text NOT NULL,
  cns text UNIQUE,
  tipo_sanguineo text,
  foto_chave text,
  origem text NOT NULL CHECK (origem IN ('autocadastro', 'equipe')),
  situacao text NOT NULL CHECK (situacao IN ('ativo', 'inativo')),
  unidade_id uuid,
  motivo_inativacao text,
  inativado_em timestamptz,
  inativado_por uuid REFERENCES usuario (id)
);

CREATE TABLE IF NOT EXISTS auditoria (
  id uuid PRIMARY KEY,
  quando timestamptz NOT NULL,
  autor_id uuid,
  ficha text NOT NULL,
  ficha_id uuid NOT NULL,
  acao text NOT NULL,
  campo text
);
