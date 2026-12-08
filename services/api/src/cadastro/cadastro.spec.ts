import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "pg";
import { migrar, urlDoBanco } from "../db/migrar.ts";

const usuarioId = "11111111-1111-4111-8111-111111111111";
const pacienteId = "22222222-2222-4222-8222-222222222222";

test("setup insere usuario e paciente e le de volta", async () => {
  await migrar();
  const client = new Client({ connectionString: urlDoBanco() });
  await client.connect();
  try {
    await client.query("DELETE FROM paciente WHERE id = $1", [pacienteId]);
    await client.query("DELETE FROM usuario WHERE id = $1", [usuarioId]);
    await client.query(
      `INSERT INTO usuario (id, keycloak_id, email, nome, tipo, situacao)
       VALUES ($1, $2, $3, $4, 'cidadao', 'ativo')`,
      [usuarioId, "kc-task1", "task1-setup@todasaude.local", "Pessoa Task"],
    );
    await client.query(
      `INSERT INTO paciente (
         id, usuario_id, nome, nascimento, cpf, telefone, email,
         logradouro, numero, bairro, municipio, origem, situacao
       ) VALUES (
         $1, $2, $3, '1990-01-02', '12345678901', '11999999999', $4,
         'Rua A', '10', 'Centro', 'Cidade', 'autocadastro', 'ativo'
       )`,
      [pacienteId, usuarioId, "Pessoa Task", "task1-setup@todasaude.local"],
    );
    const lido = await client.query<{
      nome: string;
      email: string;
      cpf: string;
      situacao: string;
    }>(
      `SELECT p.nome, p.email, p.cpf, p.situacao
       FROM paciente p
       JOIN usuario u ON u.id = p.usuario_id
       WHERE p.id = $1 AND u.email = $2`,
      [pacienteId, "task1-setup@todasaude.local"],
    );
    assert.equal(lido.rowCount, 1);
    assert.equal(lido.rows[0].nome, "Pessoa Task");
    assert.equal(lido.rows[0].email, "task1-setup@todasaude.local");
    assert.equal(lido.rows[0].cpf, "12345678901");
    assert.equal(lido.rows[0].situacao, "ativo");
    const migracao = await client.query(
      "SELECT nome FROM schema_migracao WHERE nome = '001_cadastro_acesso.sql'",
    );
    assert.equal(migracao.rowCount, 1);
  } finally {
    await client.query("DELETE FROM paciente WHERE id = $1", [pacienteId]);
    await client.query("DELETE FROM usuario WHERE id = $1", [usuarioId]);
    await client.end();
  }
});
