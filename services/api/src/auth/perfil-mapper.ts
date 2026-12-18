import type { PortasAutenticacao } from "./portas.ts";
import { ErroHttp } from "./erro.ts";
import type { Pool } from "pg";
import { derivarCbo } from "../profissionais/cbo.ts";

export type Perfil = "paciente" | "profissional" | "admin" | "gestor";

export function perfilParaPapel(perfil: Perfil, profissionalPapel?: string): string {
  switch (perfil) {
    case "paciente":
      return "cidadao";
    case "profissional":
      if (!profissionalPapel) {
        throw new ErroHttp(400, "Perfil profissional requer papel derivado do CBO.");
      }
      return profissionalPapel;
    case "admin":
      return "gestao";
    case "gestor":
      return "gestao_unidade";
  }
}

export function papelParaPerfil(papel: string): Perfil {
  switch (papel) {
    case "cidadao":
      return "paciente";
    case "medicina":
    case "enfermagem":
    case "odontologia":
    case "apoio":
      return "profissional";
    case "gestao":
      return "admin";
    case "gestao_unidade":
      return "gestor";
    default:
      return "paciente";
  }
}

export function perfilValido(perfil: string): perfil is Perfil {
  return ["paciente", "profissional", "admin", "gestor"].includes(perfil);
}

export async function derivarPapelProfissional(
  cbo: string,
  pool: Pool,
): Promise<{ papel: string; conselho: string }> {
  const derivado = derivarCbo(cbo);
  if (!derivado) {
    throw new ErroHttp(400, "CBO fora do catálogo.");
  }
  return { papel: derivado.papel, conselho: derivado.conselho };
}

export async function resolverPerfilESituacao(
  contaId: string,
  pool: Pool,
): Promise<{ perfil: Perfil; situacao: string; email: string; nome: string } | null> {
  const linha = await pool.query<{
    id: string;
    perfil: string;
    situacao: string;
    email: string;
    nome: string;
  }>("select id, perfil, situacao, email, nome from usuario where conta_id = $1", [contaId]);
  const row = linha.rows[0];
  if (!row) return null;
  return {
    perfil: row.perfil as Perfil,
    situacao: row.situacao,
    email: row.email,
    nome: row.nome,
  };
}