import { urlDaApi, type Resposta } from "./index";

export type MedicoAgendamento = {
  id: string;
  nome: string;
  cpf: string | null;
  crm: string;
  conselho: string;
  numeroConselho: string;
  ufConselho: string;
  cbo: string;
  especialidade: string;
  unidade: string;
  clienteId: string;
};

export type SlotAgendamento = {
  id: string;
  clienteId: string;
  unidadeId: string;
  especialidade: string;
  data: string;
  horario: string;
  duracaoMin: number;
  medicoId: string | null;
  medicoNome: string | null;
  medicoCrm: string | null;
  medicoCpf: string | null;
  pacienteId: string | null;
  pacienteNome: string | null;
  pacienteCpf: string | null;
  pacienteTelefone: string | null;
};

export type CorpoLoteAgendamento = {
  unidadeId: string;
  especialidade: string;
  dataInicio: string;
  dataFim: string;
  excluirSabado?: boolean;
  excluirDomingo?: boolean;
  horaInicio: string;
  horaFim: string;
  duracaoMin: number;
  medicoId?: string | null;
};

export type CorpoAtribuirMedicoAgendamento = {
  unidadeId: string;
  especialidade: string;
  dataInicio: string;
  dataFim: string;
  excluirSabado?: boolean;
  excluirDomingo?: boolean;
  horaInicio: string;
  horaFim: string;
  duracaoMin: number;
  medicoId: string;
};

export type ResultadoLoteAgendamento = {
  diasCriados: number;
  diasAtualizados: number;
  totalDias: number;
  datas: string[];
};

export type ResultadoAtribuirMedico = {
  diasCriados: number;
  diasAtualizados: number;
  slotsAtualizados: number;
  slotsCriados: number;
  totalDias: number;
  datas: string[];
};

async function pedir<T>(
  base: string,
  caminho: string,
  token: string,
  init?: { method?: string; corpo?: unknown },
): Promise<Resposta<T>> {
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(base, caminho), {
      method: init?.method ?? "GET",
      headers: {
        authorization: `Bearer ${token}`,
        ...(init?.corpo !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: init?.corpo !== undefined ? JSON.stringify(init.corpo) : undefined,
    });
  } catch {
    return { ok: false, status: 0, mensagem: "A API ainda não respondeu." };
  }
  let json: unknown;
  try {
    const texto = await resposta.text();
    json = texto ? (JSON.parse(texto) as unknown) : null;
  } catch {
    return { ok: false, status: resposta.status, mensagem: "A API ainda não respondeu." };
  }
  if (!resposta.ok) {
    const mensagem =
      json && typeof json === "object" && "mensagem" in json && typeof json.mensagem === "string"
        ? json.mensagem
        : "Não foi possível concluir a operação de agendamento.";
    return { ok: false, status: resposta.status, mensagem };
  }
  return { ok: true, status: resposta.status, corpo: json as T };
}

export function listarMedicosAgendamento(
  base: string,
  token: string,
  filtros?: { q?: string; unidadeId?: string },
) {
  const params = new URLSearchParams();
  if (filtros?.q?.trim()) params.set("q", filtros.q.trim());
  if (filtros?.unidadeId?.trim()) params.set("unidadeId", filtros.unidadeId.trim());
  const qs = params.toString();
  return pedir<MedicoAgendamento[]>(
    base,
    qs ? `/agendamentos/medicos?${qs}` : "/agendamentos/medicos",
    token,
  );
}

export function listarSlotsAgendamento(
  base: string,
  token: string,
  filtros: { unidadeId: string; especialidade: string },
) {
  const params = new URLSearchParams({
    unidadeId: filtros.unidadeId,
    especialidade: filtros.especialidade,
  });
  return pedir<SlotAgendamento[]>(base, `/agendamentos/slots?${params.toString()}`, token);
}

export function salvarLoteAgendamento(
  base: string,
  token: string,
  corpo: CorpoLoteAgendamento,
) {
  return pedir<ResultadoLoteAgendamento>(base, "/agendamentos/lote", token, {
    method: "POST",
    corpo,
  });
}

export function atribuirMedicoPeriodo(
  base: string,
  token: string,
  corpo: CorpoAtribuirMedicoAgendamento,
) {
  return pedir<ResultadoAtribuirMedico>(base, "/agendamentos/atribuir-medico", token, {
    method: "POST",
    corpo,
  });
}

export function removerMedicoDoSlot(base: string, token: string, slotId: string) {
  return pedir<SlotAgendamento>(
    base,
    `/agendamentos/slots/${encodeURIComponent(slotId)}/medico`,
    token,
    { method: "DELETE" },
  );
}

export function agendarPacienteNoSlot(
  base: string,
  token: string,
  slotId: string,
  pacienteId: string | null,
) {
  return pedir<SlotAgendamento>(
    base,
    `/agendamentos/slots/${encodeURIComponent(slotId)}/paciente`,
    token,
    { method: "PATCH", corpo: { pacienteId } },
  );
}
