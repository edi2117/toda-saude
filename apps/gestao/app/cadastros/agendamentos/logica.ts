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

export const DURACOES_CONSULTA = [15, 20, 30, 45, 60] as const;

export function dataIsoHoje(offsetDias = 0, base = new Date()): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDias);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatarDataBR(dataIso: string): string {
  const partes = dataIso.split("-");
  if (partes.length !== 3) return dataIso;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

export function rotuloDataChip(dataIso: string, hojeIso: string, amanhaIso: string): string {
  if (!dataIso) return "Selecionar data";
  if (dataIso === hojeIso) return `Hoje (${formatarDataBR(dataIso)})`;
  if (dataIso === amanhaIso) return `Amanhã (${formatarDataBR(dataIso)})`;
  return formatarDataBR(dataIso);
}

export function formatarCpf(cpf: string | null | undefined): string {
  if (!cpf) return "—";
  const d = cpf.replace(/\D/g, "");
  if (d.length !== 11) return cpf;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function gerarDatasNoPeriodo(
  dataInicio: string,
  dataFim: string,
  excluirSabado: boolean,
  excluirDomingo: boolean,
): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataInicio) || !/^\d{4}-\d{2}-\d{2}$/.test(dataFim)) {
    return [];
  }
  const [yi, mi, di] = dataInicio.split("-").map(Number);
  const [yf, mf, df] = dataFim.split("-").map(Number);
  const inicio = new Date(Date.UTC(yi!, mi! - 1, di!));
  const fim = new Date(Date.UTC(yf!, mf! - 1, df!));
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) || inicio > fim) {
    return [];
  }

  const datas: string[] = [];
  const atual = new Date(inicio);
  while (atual <= fim) {
    const dow = atual.getUTCDay();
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

export function filtrarMedicos<
  T extends { nome: string; cpf: string | null; crm: string; numeroConselho?: string },
>(medicos: T[], busca: string): T[] {
  const termo = busca.trim().toLowerCase();
  if (!termo) return medicos;
  const temLetras = /[a-z]/i.test(termo);
  const digitos = temLetras ? "" : termo.replace(/\D/g, "");
  return medicos.filter((m) => {
    if (m.nome.toLowerCase().includes(termo)) return true;
    if (m.crm.toLowerCase().includes(termo)) return true;
    if (m.numeroConselho && m.numeroConselho.toLowerCase().includes(termo)) return true;
    const cpfFormatado = formatarCpf(m.cpf).toLowerCase();
    if (cpfFormatado.includes(termo)) return true;
    if (digitos.length >= 2 && (m.cpf ?? "").replace(/\D/g, "").includes(digitos)) return true;
    return false;
  });
}

export function filtrarPacientes<T extends { nome: string; cpf: string }>(
  pacientes: T[],
  busca: string,
): T[] {
  const termo = busca.trim().toLowerCase();
  if (!termo) return pacientes;
  const temLetras = /[a-z]/i.test(termo);
  const digitos = temLetras ? "" : termo.replace(/\D/g, "");
  return pacientes.filter((p) => {
    if (p.nome.toLowerCase().includes(termo)) return true;
    if (formatarCpf(p.cpf).toLowerCase().includes(termo)) return true;
    if (digitos.length >= 2 && p.cpf.replace(/\D/g, "").includes(digitos)) return true;
    return false;
  });
}

export function calcularKpisSlots<T extends { medicoId: string | null; pacienteId: string | null }>(
  slots: T[],
): { totalSlots: number; atendimentoLivre: number } {
  let atendimentoLivre = 0;
  for (const s of slots) {
    if (!s.medicoId && !s.pacienteId) atendimentoLivre += 1;
  }
  return { totalSlots: slots.length, atendimentoLivre };
}

export function statusDiaCalendario<T extends { data: string; pacienteId: string | null }>(
  slots: T[],
  dataIso: string,
): "disponivel" | "ocupado" | "sem_agenda" {
  const doDia = slots.filter((s) => s.data === dataIso);
  if (doDia.length === 0) return "sem_agenda";
  return doDia.some((s) => !s.pacienteId) ? "disponivel" : "ocupado";
}

export function datasUnicasOrdenadas<T extends { data: string }>(slots: T[]): string[] {
  return [...new Set(slots.map((s) => s.data))].sort();
}
