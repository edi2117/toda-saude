import type { Agenda, Agendamento } from "@todasaude/api-client";

const MEIA_HORA = 30 * 60 * 1000;

export type EventoDaAgenda = {
  id?: string;
  title: string;
  start: string;
  end: string;
  className: "livre" | "ocupado" | "bloqueado";
  interactive: boolean;
  extendedProps: { inicio: string; agendamento?: Agendamento };
};

export function eventosDaAgenda(agenda: Agenda): EventoDaAgenda[] {
  return [
    ...agenda.livres.map(
      (inicio): EventoDaAgenda => ({
        id: `livre-${inicio}`,
        title: "Livre",
        start: inicio,
        end: meiaHoraDepois(inicio),
        className: "livre",
        interactive: true,
        extendedProps: { inicio },
      }),
    ),
    ...agenda.agendamentos.map(
      (agendamento): EventoDaAgenda => ({
        id: agendamento.id,
        title: agendamento.paciente.nome,
        start: agendamento.inicio,
        end: agendamento.fim,
        className: "ocupado",
        interactive: true,
        extendedProps: { inicio: agendamento.inicio, agendamento },
      }),
    ),
    ...agenda.bloqueios.map(
      ({ id, inicio, fim, motivo }): EventoDaAgenda => ({
        id: id ?? undefined,
        title: motivo ? `Bloqueado: ${motivo}` : "Bloqueado",
        start: inicio,
        end: fim,
        className: "bloqueado",
        interactive: false,
        extendedProps: { inicio },
      }),
    ),
  ];
}

export function formatarCpf(cpf: string): string {
  return cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

const MOMENTO = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

// A hora é de parede: lida e escrita em UTC, não muda com o fuso do navegador.
export function formatarMomento(momento: string): string {
  return MOMENTO.format(new Date(`${momento}Z`));
}

function meiaHoraDepois(inicio: string): string {
  return new Date(Date.parse(`${inicio}Z`) + MEIA_HORA).toISOString().slice(0, 16);
}
