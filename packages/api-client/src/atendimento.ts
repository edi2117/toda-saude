import { pedir } from "./profissionais";

export type ProfissionalAgenda = {
  id: string;
  nome: string;
  papel: string;
  cbo: string;
  especialidade: string;
  agendavel: boolean;
};

export type PacienteAgenda = { id: string; nome: string; cpf: string };

export type Intervalo = { diaSemana: number; inicio: string; fim: string };

export type Bloqueio = { id: string | null; inicio: string; fim: string; motivo: string | null };

export type Agendamento = {
  id: string;
  inicio: string;
  fim: string;
  paciente: { id: string; nome: string };
  profissional: { id: string; nome: string; cbo: string; especialidade: string };
};

export type Configuracao = { intervalos: Intervalo[]; bloqueios: Bloqueio[] };

export type Agenda = {
  agora: string;
  profissional: ProfissionalAgenda;
  intervalos: Intervalo[];
  bloqueios: Bloqueio[];
  agendamentos: Agendamento[];
  livres: string[];
};

export type CorpoPacienteRapido = {
  nome: string;
  cpf: string;
  nascimento: string;
  telefone: string;
};

export type CorpoBloqueio = { inicio: string; fim: string; motivo?: string | null };

export type CorpoAgendamento = { profissionalId: string; pacienteId: string; inicio: string };

export function listarProfissionaisDaUnidade(base: string, token: string) {
  return pedir<ProfissionalAgenda[]>(base, "/atendimento/profissionais", token);
}

export function buscarPacientes(base: string, token: string, q: string) {
  return pedir<PacienteAgenda[]>(base, "/atendimento/pacientes/busca", token, {
    method: "POST",
    corpo: { q },
  });
}

export function cadastrarPacienteRapido(base: string, token: string, corpo: CorpoPacienteRapido) {
  return pedir<PacienteAgenda>(base, "/atendimento/pacientes", token, { method: "POST", corpo });
}

export function listarConsultasDoPaciente(base: string, token: string, pacienteId: string) {
  return pedir<Agendamento[]>(
    base,
    `/atendimento/pacientes/${encodeURIComponent(pacienteId)}/agendamentos`,
    token,
  );
}

export function obterAgenda(
  base: string,
  token: string,
  profissionalId: string,
  periodo: { de: string; ate: string },
) {
  const query = new URLSearchParams(periodo);
  return pedir<Agenda>(base, `${caminhoDoProfissional(profissionalId)}/agenda?${query}`, token);
}

export function obterExpediente(base: string, token: string, profissionalId: string) {
  return pedir<Configuracao>(base, `${caminhoDoProfissional(profissionalId)}/expediente`, token);
}

export function salvarExpediente(
  base: string,
  token: string,
  profissionalId: string,
  intervalos: Intervalo[],
) {
  return pedir<Configuracao>(base, `${caminhoDoProfissional(profissionalId)}/expediente`, token, {
    method: "PUT",
    corpo: { intervalos },
  });
}

export function criarBloqueio(
  base: string,
  token: string,
  profissionalId: string,
  corpo: CorpoBloqueio,
) {
  return pedir<Bloqueio>(base, `${caminhoDoProfissional(profissionalId)}/bloqueios`, token, {
    method: "POST",
    corpo,
  });
}

export function removerBloqueio(base: string, token: string, id: string) {
  return pedir<{ ok: true }>(base, `/atendimento/bloqueios/${encodeURIComponent(id)}`, token, {
    method: "DELETE",
  });
}

export function agendarConsulta(base: string, token: string, corpo: CorpoAgendamento) {
  return pedir<Agendamento>(base, "/atendimento/agendamentos", token, { method: "POST", corpo });
}

export function cancelarConsulta(base: string, token: string, id: string, motivo: string) {
  return pedir<{ ok: true }>(
    base,
    `/atendimento/agendamentos/${encodeURIComponent(id)}/cancelar`,
    token,
    { method: "POST", corpo: { motivo } },
  );
}

export function reagendarConsulta(base: string, token: string, id: string, inicio: string) {
  return pedir<Agendamento>(
    base,
    `/atendimento/agendamentos/${encodeURIComponent(id)}/reagendar`,
    token,
    { method: "POST", corpo: { inicio } },
  );
}

function caminhoDoProfissional(id: string) {
  return `/atendimento/profissionais/${encodeURIComponent(id)}`;
}
