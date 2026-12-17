import path from "node:path";
import { pathToFileURL } from "node:url";
import { ErroHttp } from "../auth/erro.ts";
import type { Intervalo } from "./horarios.ts";

export type Esquema<T> = {
  safeParse(
    valor: unknown,
  ):
    | { success: true; data: T }
    | { success: false; error: { issues: { message?: string }[] } };
};

export type EsquemasAgenda = {
  corpoPacienteRapido: Esquema<{
    nome: string;
    cpf: string;
    nascimento: string;
    telefone: string;
  }>;
  corpoExpediente: Esquema<{ intervalos: Intervalo[] }>;
  corpoBloqueio: Esquema<{ inicio: string; fim: string; motivo: string | null }>;
  corpoAgendamento: Esquema<{ profissionalId: string; pacienteId: string; inicio: string }>;
  corpoCancelamento: Esquema<{ motivo: string }>;
  corpoReagendamento: Esquema<{ inicio: string }>;
};

// o TypeScript trocaria import() por require() no build em CommonJS
const importarModulo = new Function(
  "especificador",
  "return import(especificador)",
) as (especificador: string) => Promise<EsquemasAgenda>;

export async function carregarEsquemasAgenda(diretorio: string): Promise<EsquemasAgenda> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/agenda.ts");
  const modulo = await importarModulo(pathToFileURL(arquivo).href);
  return {
    corpoPacienteRapido: modulo.corpoPacienteRapido,
    corpoExpediente: modulo.corpoExpediente,
    corpoBloqueio: modulo.corpoBloqueio,
    corpoAgendamento: modulo.corpoAgendamento,
    corpoCancelamento: modulo.corpoCancelamento,
    corpoReagendamento: modulo.corpoReagendamento,
  };
}

export function lerCorpo<T>(esquema: Esquema<T>, corpo: unknown): T {
  const lido = esquema.safeParse(corpo);
  if (!lido.success) {
    throw new ErroHttp(400, lido.error.issues[0]?.message ?? "Dados inválidos.");
  }
  return lido.data;
}
