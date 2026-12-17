export type Intervalo = { diaSemana: number; inicio: string; fim: string };
export type Periodo = { inicio: string; fim: string };

const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;
const BLOCO = 30 * MINUTO;

export function horariosDoExpediente(intervalos: Intervalo[], de: string, ate: string): string[] {
  const horarios: string[] = [];
  const limite = instante(ate);
  for (let dia = instante(de); dia < limite; dia += DIA) {
    const diaSemana = new Date(dia).getUTCDay();
    for (const intervalo of intervalos) {
      if (intervalo.diaSemana !== diaSemana) continue;
      const fim = dia + minutos(intervalo.fim) * MINUTO;
      for (let inicio = dia + minutos(intervalo.inicio) * MINUTO; inicio + BLOCO <= fim; inicio += BLOCO) {
        horarios.push(momento(inicio));
      }
    }
  }
  return horarios.sort();
}

export function livres(agenda: {
  intervalos: Intervalo[];
  bloqueios: Periodo[];
  ocupados: string[];
  de: string;
  ate: string;
  agora: string;
}): string[] {
  const ocupados = new Set(agenda.ocupados);
  return horariosDoExpediente(agenda.intervalos, agenda.de, agenda.ate).filter(
    (inicio) =>
      inicio > agenda.agora && !ocupados.has(inicio) && !cruzaBloqueio(inicio, agenda.bloqueios),
  );
}

export function motivoDeRecusa(
  inicio: string,
  agenda: { intervalos: Intervalo[]; bloqueios: Periodo[]; agora: string },
): "passado" | "fora_do_expediente" | "bloqueado" | null {
  if (inicio <= agenda.agora) return "passado";
  const dia = inicio.slice(0, 10);
  const diaSeguinte = momento(instante(dia) + DIA).slice(0, 10);
  if (!horariosDoExpediente(agenda.intervalos, dia, diaSeguinte).includes(inicio)) {
    return "fora_do_expediente";
  }
  if (cruzaBloqueio(inicio, agenda.bloqueios)) return "bloqueado";
  return null;
}

function cruzaBloqueio(inicio: string, bloqueios: Periodo[]): boolean {
  const fim = momento(instante(inicio) + BLOCO);
  return bloqueios.some((bloqueio) => inicio < bloqueio.fim && fim > bloqueio.inicio);
}

function instante(texto: string): number {
  const [data, hora = "00:00"] = texto.split("T");
  const [ano, mes, dia] = data.split("-").map(Number);
  return Date.UTC(ano, mes - 1, dia) + minutos(hora) * MINUTO;
}

function minutos(hora: string): number {
  const [horas, resto] = hora.split(":").map(Number);
  return horas * 60 + resto;
}

function momento(valor: number): string {
  return new Date(valor).toISOString().slice(0, 16);
}
