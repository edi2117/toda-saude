import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Pool } from "pg";

const VERSAO = "001_profissional.sql";

function primeiroQueExiste(candidatos: string[]): string {
  for (const caminho of candidatos) {
    try {
      readFileSync(caminho);
      return caminho;
    } catch {
      continue;
    }
  }
  throw new Error("Arquivo da migração não encontrado");
}

export function caminhoDoCsv(cwd = process.cwd()): string {
  return primeiroQueExiste([
    join(cwd, "cadastros/cbo-cabergs-tiss-2021.csv"),
    join(cwd, "../../cadastros/cbo-cabergs-tiss-2021.csv"),
  ]);
}

function caminhoDoSql(cwd = process.cwd()): string {
  return primeiroQueExiste([
    join(cwd, "services/api/db/001_profissional.sql"),
    join(cwd, "db/001_profissional.sql"),
  ]);
}

export function lerCbo(caminho: string): { codigo: string; descricao: string }[] {
  const texto = readFileSync(caminho, "utf8");
  const linhas = texto.split(/\r?\n/).filter((linha) => linha.trim() !== "");
  const corpo = linhas.slice(1);
  return corpo.map((linha) => {
    const virgula = linha.indexOf(",");
    if (virgula < 0) {
      throw new Error("Linha de CBO sem código");
    }
    return {
      codigo: linha.slice(0, virgula).trim(),
      descricao: linha.slice(virgula + 1).trim(),
    };
  });
}

export async function migrar(pool: Pool, cwd = process.cwd()): Promise<void> {
  await pool.query(
    "create table if not exists schema_migrations (version text primary key)",
  );
  const ja = await pool.query("select 1 from schema_migrations where version = $1", [
    VERSAO,
  ]);
  if (ja.rowCount === 1) {
    return;
  }

  const cliente = await pool.connect();
  try {
    await cliente.query("begin");
    const linhas = lerCbo(caminhoDoCsv(cwd));
    const sql = readFileSync(caminhoDoSql(cwd), "utf8");
    await cliente.query(sql);
    for (const linha of linhas) {
      await cliente.query("insert into cbo (codigo, descricao) values ($1, $2)", [
        linha.codigo,
        linha.descricao,
      ]);
    }
    await cliente.query("insert into schema_migrations (version) values ($1)", [VERSAO]);
    await cliente.query("commit");
  } catch (erro) {
    await cliente.query("rollback");
    throw erro;
  } finally {
    cliente.release();
  }
}
