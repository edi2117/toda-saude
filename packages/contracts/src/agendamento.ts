export const ESPECIALIDADES_AGENDAMENTO = [
  "Clínica Geral",
  "Cardiologia",
  "Pediatria",
  "Ortopedia",
  "Ginecologia e Obstetrícia",
  "Dermatologia",
  "Psiquiatria",
  "Endocrinologia",
  "Oftalmologia",
  "Medicina de Família e Comunidade",
] as const;

export const DURACOES_AGENDAMENTO = [15, 20, 30, 45, 60] as const;
export type DuracaoAgendamento = (typeof DURACOES_AGENDAMENTO)[number];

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

export type CorpoAgendarPaciente = {
  pacienteId: string | null;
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

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const HORA_HM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function gerarDatasPeriodo(
  dataInicio: string,
  dataFim: string,
  excluirSabado = false,
  excluirDomingo = false,
): string[] {
  if (!DATA_ISO.test(dataInicio) || !DATA_ISO.test(dataFim)) return [];
  const [yi, mi, di] = dataInicio.split("-").map(Number);
  const [yf, mf, df] = dataFim.split("-").map(Number);
  const inicio = new Date(Date.UTC(yi!, mi! - 1, di!));
  const fim = new Date(Date.UTC(yf!, mf! - 1, df!));
  if (
    Number.isNaN(inicio.getTime()) ||
    Number.isNaN(fim.getTime()) ||
    inicio.getUTCFullYear() !== yi ||
    inicio.getUTCMonth() !== mi! - 1 ||
    inicio.getUTCDate() !== di ||
    fim.getUTCFullYear() !== yf ||
    fim.getUTCMonth() !== mf! - 1 ||
    fim.getUTCDate() !== df ||
    inicio > fim
  ) {
    return [];
  }

  const datas: string[] = [];
  const atual = new Date(inicio);
  while (atual <= fim) {
    const dow = atual.getUTCDay(); // 0 = Domingo, 6 = Sábado
    if (!(excluirSabado && dow === 6) && !(excluirDomingo && dow === 0)) {
      const y = atual.getUTCFullYear();
      const m = String(atual.getUTCMonth() + 1).padStart(2, "0");
      const d = String(atual.getUTCDate()).padStart(2, "0");
      datas.push(`${y}-${m}-${d}`);
    }
    atual.setUTCDate(atual.getUTCDate() + 1);
  }
  return datas;
}

export function gerarHorariosGrade(
  horaInicio: string,
  horaFim: string,
  duracaoMin: number,
): string[] {
  if (!HORA_HM.test(horaInicio) || !HORA_HM.test(horaFim)) return [];
  if (!DURACOES_AGENDAMENTO.includes(duracaoMin as DuracaoAgendamento)) return [];
  const [hi, mi] = horaInicio.split(":").map(Number);
  const [hf, mf] = horaFim.split(":").map(Number);
  const inicioMin = hi! * 60 + mi!;
  const fimMin = hf! * 60 + mf!;
  if (inicioMin >= fimMin) return [];

  const horarios: string[] = [];
  for (let min = inicioMin; min + duracaoMin <= fimMin; min += duracaoMin) {
    const hh = String(Math.floor(min / 60)).padStart(2, "0");
    const mm = String(min % 60).padStart(2, "0");
    horarios.push(`${hh}:${mm}`);
  }
  return horarios;
}
