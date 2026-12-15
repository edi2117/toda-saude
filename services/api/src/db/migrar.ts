import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

const MIGRACAO = "001_cadastro_acesso.sql";

const COLUNAS: Record<string, Record<string, string>> = {
  usuario: {
    id: "uuid",
    keycloak_id: "text",
    email: "text",
    nome: "text",
    tipo: "text",
    situacao: "text",
  },
  paciente: {
    id: "uuid",
    usuario_id: "uuid",
    nome: "text",
    nascimento: "date",
    cpf: "text",
    telefone: "text",
    email: "text",
    logradouro: "text",
    numero: "text",
    bairro: "text",
    municipio: "text",
    cns: "text",
    tipo_sanguineo: "text",
    foto_chave: "text",
    origem: "text",
    situacao: "text",
    unidade_id: "uuid",
    motivo_inativacao: "text",
    inativado_em: "timestamp with time zone",
    inativado_por: "uuid",
  },
  auditoria: {
    id: "uuid",
    quando: "timestamp with time zone",
    autor_id: "uuid",
    ficha: "text",
    ficha_id: "uuid",
    acao: "text",
    campo: "text",
  },
};

function caminhoDaMigracao(): string {
  const candidatos = [
    join(process.cwd(), "services/api/migrations", MIGRACAO),
    join(process.cwd(), "migrations", MIGRACAO),
  ];
  const achado = candidatos.find((caminho) => existsSync(caminho));
  if (!achado) {
    throw new Error(`migration ${MIGRACAO} nao encontrada`);
  }
  return achado;
}

export function urlDoBanco(): string {
  return (
    process.env.DATABASE_URL ??
    "postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude"
  );
}

export async function migrar(url = urlDoBanco()): Promise<void> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migracao (
        nome text PRIMARY KEY,
        aplicada_em timestamptz NOT NULL DEFAULT now()
      )
    `);
    const ja = await client.query(
      "SELECT 1 FROM schema_migracao WHERE nome = $1",
      [MIGRACAO],
    );
    if (ja.rowCount === 0) {
      const sql = readFileSync(caminhoDaMigracao(), "utf8");
      await client.query(sql);
      await conferirColunas(client);
      await client.query("INSERT INTO schema_migracao (nome) VALUES ($1)", [
        MIGRACAO,
      ]);
    }
  } finally {
    await client.end();
  }
}

async function conferirColunas(client: Client): Promise<void> {
  const achadas = await client.query<{
    table_name: string;
    column_name: string;
    data_type: string;
  }>(
    `SELECT table_name, column_name, data_type
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = ANY($1::text[])`,
    [Object.keys(COLUNAS)],
  );
  const porTabela = new Map<string, Map<string, string>>();
  for (const linha of achadas.rows) {
    const colunas = porTabela.get(linha.table_name) ?? new Map();
    colunas.set(linha.column_name, linha.data_type);
    porTabela.set(linha.table_name, colunas);
  }
  const erros: string[] = [];
  for (const [tabela, esperadas] of Object.entries(COLUNAS)) {
    const reais = porTabela.get(tabela);
    for (const [coluna, tipo] of Object.entries(esperadas)) {
      const real = reais?.get(coluna);
      if (real !== tipo) {
        erros.push(`${tabela}.${coluna} esperado ${tipo}, achado ${real ?? "ausente"}`);
      }
    }
  }
  if (erros.length > 0) {
    throw new Error(
      `schema de cadastro diferente do esperado: ${erros.join("; ")}`,
    );
  }
}
