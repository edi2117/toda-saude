DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM schema_migracao
    WHERE nome <> '001_cadastro_acesso.sql'
  ) THEN
    RAISE EXCEPTION 'ha migration posterior';
  END IF;
END $$;

DROP TABLE IF EXISTS auditoria;
DROP TABLE IF EXISTS paciente;
DROP TABLE IF EXISTS usuario;
DELETE FROM schema_migracao WHERE nome = '001_cadastro_acesso.sql';
