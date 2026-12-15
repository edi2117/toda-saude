import { Pool } from "pg";

export function criarPool(databaseUrl = process.env.DATABASE_URL): Pool {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL ausente");
  }
  return new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 5_000 });
}
