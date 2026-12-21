import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { type Dependencias, exigirGestao } from "../auth/guard.ts";

export type ClienteLista = {
  id: string;
  nome: string;
  tipo: string;
  endereco: string | null;
  telefone: string | null;
  email: string | null;
  fotoChave: string | null;
};

export async function listarClientes(
  autorizacao: string | undefined,
  deps: Dependencias,
): Promise<ClienteLista[]> {
  await exigirGestao(autorizacao, deps, "Sem permissão.");
  const linhas = await deps.pool.query<ClienteLista>(
    `select
       id,
       nome,
       tipo,
       endereco,
       telefone,
       email,
       foto_chave as "fotoChave"
     from cliente
     order by nome, id`,
  );
  return linhas.rows;
}

export async function resolverClienteDoCadastro(
  pool: Pool,
  ator: { perfil: "admin" | "gestor"; clienteId: string | null },
  clienteId: string | undefined,
): Promise<string> {
  if (ator.perfil === "gestor") {
    if (!ator.clienteId) {
      throw new ErroHttp(403, "Sem permissão para este cliente.");
    }
    if (clienteId !== undefined && clienteId !== ator.clienteId) {
      throw new ErroHttp(403, "Sem permissão para este cliente.");
    }
    return ator.clienteId;
  }
  if (!clienteId) {
    throw new ErroHttp(400, "Escolha o cliente.");
  }
  const existe = await pool.query("select id from cliente where id = $1", [clienteId]);
  if (!existe.rows[0]) {
    throw new ErroHttp(400, "Escolha o cliente.");
  }
  return clienteId;
}

export function recusarClienteDoAdministrador(clienteId: string | undefined): void {
  if (clienteId !== undefined) {
    throw new ErroHttp(400, "Administrador não fica em cliente.");
  }
}
