import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Pool } from "pg";

const VERSAO = "001_profissional.sql";
const VERSAO_FICHA = "002_profissional_ficha.sql";
const VERSAO_CADASTRO = "001_cadastro_acesso.sql";

export function caminhoDoCsv(cwd = process.cwd()): string {
  return primeiroExistente(cwd, [
    "cadastros/cbo-cabergs-tiss-2021.csv",
    "../../cadastros/cbo-cabergs-tiss-2021.csv",
  ]);
}

export function caminhoDoSql(cwd = process.cwd()): string {
  return primeiroExistente(cwd, [
    "services/api/db/001_profissional.sql",
    "db/001_profissional.sql",
  ]);
}

export function caminhoDaFicha(cwd = process.cwd()): string {
  return primeiroExistente(cwd, [
    "services/api/db/002_profissional_ficha.sql",
    "db/002_profissional_ficha.sql",
  ]);
}

export function caminhoDoCadastro(cwd = process.cwd()): string {
  return primeiroExistente(cwd, [
    "services/api/migrations/001_cadastro_acesso.sql",
    "migrations/001_cadastro_acesso.sql",
  ]);
}

function primeiroExistente(cwd: string, relativos: string[]): string {
  const achado = relativos
    .map((relativo) => path.join(cwd, relativo))
    .find((candidato) => existsSync(candidato));
  if (!achado) {
    throw new Error("Arquivo da migração não encontrado");
  }
  return achado;
}

export function lerCbo(texto: string): { codigo: string; descricao: string }[] {
  const linhas = texto.split(/\r?\n/).filter((linha) => linha.trim().length > 0);
  const corpo = linhas[0]?.startsWith("codigo,") ? linhas.slice(1) : linhas;
  return corpo.map((linha) => {
    const virgula = linha.indexOf(",");
    if (virgula < 1) {
      throw new Error("CSV do CBO ilegível");
    }
    return {
      codigo: linha.slice(0, virgula).trim(),
      descricao: linha.slice(virgula + 1).trim(),
    };
  });
}

async function registrada(pool: Pool, nome: string): Promise<boolean> {
  const ja = await pool.query("select 1 from schema_migracao where nome = $1", [nome]);
  return (ja.rowCount ?? 0) > 0;
}

async function aplicarArquivo(pool: Pool, arquivo: string, nome: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(readFileSync(arquivo, "utf8"));
    await client.query("insert into schema_migracao (nome) values ($1)", [nome]);
    await client.query("commit");
  } catch (erro) {
    await client.query("rollback");
    throw erro;
  } finally {
    client.release();
  }
}

export async function migrar(pool: Pool, cwd = process.cwd()): Promise<void> {
  await pool.query(
    `create table if not exists schema_migracao (
       nome text primary key,
       aplicada_em timestamptz not null default now()
     )`,
  );
  if (!(await registrada(pool, VERSAO_CADASTRO))) {
    await aplicarArquivo(pool, caminhoDoCadastro(cwd), VERSAO_CADASTRO);
  }

  if (!(await registrada(pool, VERSAO))) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      const linhas = lerCbo(readFileSync(caminhoDoCsv(cwd), "utf8"));
      if (linhas.length !== 83) {
        throw new Error(`CSV do CBO tem ${linhas.length} linhas, esperadas 83`);
      }
      await client.query(readFileSync(caminhoDoSql(cwd), "utf8"));
      for (const linha of linhas) {
        await client.query("insert into cbo (codigo, descricao) values ($1, $2)", [
          linha.codigo,
          linha.descricao,
        ]);
      }
      await client.query("insert into schema_migracao (nome) values ($1)", [VERSAO]);
      await client.query("commit");
    } catch (erro) {
      await client.query("rollback");
      throw erro;
    } finally {
      client.release();
    }
  }

  if (!(await registrada(pool, VERSAO_FICHA))) {
    await aplicarArquivo(pool, caminhoDaFicha(cwd), VERSAO_FICHA);
  }
}
