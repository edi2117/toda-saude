"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DatesSetArg, EventClickArg } from "@fullcalendar/core";
import ptBr from "@fullcalendar/core/locales/pt-br";
import listPlugin from "@fullcalendar/list";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import {
  obterAgenda,
  type Agenda,
  type Agendamento,
  type ProfissionalAgenda,
} from "@todasaude/api-client";
import { urlDaApi } from "../sessao";
import type { TratarFalha } from "./agenda";
import { eventosDaAgenda } from "./eventos";

const FALHA = "Não foi possível atualizar a agenda.";
const DIFERENCA_TOLERADA = 5 * 60 * 1000;

type Periodo = { de: string; ate: string };

export default function Grade({
  token,
  profissional,
  tratarFalha,
  aoAcionarLivre,
  aoAcionarOcupado,
}: {
  token: string;
  profissional: ProfissionalAgenda;
  tratarFalha: TratarFalha;
  aoAcionarLivre?: (inicio: string) => void;
  aoAcionarOcupado?: (agendamento: Agendamento) => void;
}) {
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [montagem, setMontagem] = useState(0);
  const [relogio] = useState(criarRelogio);
  const periodo = useRef<Periodo | null>(null);
  const consulta = useRef(0);

  useEffect(
    () => () => {
      consulta.current += 1;
    },
    [],
  );

  const acionaLivre = Boolean(aoAcionarLivre);
  const acionaOcupado = Boolean(aoAcionarOcupado);
  const eventos = useMemo(
    () =>
      (agenda ? eventosDaAgenda(agenda) : []).map((evento) => ({
        ...evento,
        // sem quem trate o acionamento, o evento não recebe foco nem se anuncia como botão
        interactive:
          evento.interactive && (evento.extendedProps.agendamento ? acionaOcupado : acionaLivre),
      })),
    [agenda, acionaLivre, acionaOcupado],
  );
  const expediente = useMemo(() => horasDeExpediente(agenda), [agenda]);

  async function carregar(pedido: Periodo) {
    periodo.current = pedido;
    const minha = ++consulta.current;
    setCarregando(true);
    const resposta = await obterAgenda(urlDaApi(), token, profissional.id, pedido);
    if (minha !== consulta.current) return;
    if (resposta.ok) {
      setAgenda(resposta.corpo);
      setErro("");
      setCarregando(false);
      // o FullCalendar só recalcula a semana e o dia atual quando monta
      if (relogio.acertar(resposta.corpo.agora)) setMontagem((atual) => atual + 1);
      return;
    }
    const mensagem = await tratarFalha(resposta);
    if (!mensagem || minha !== consulta.current) return;
    setErro(resposta.status === 401 ? mensagem : FALHA);
    setCarregando(false);
  }

  function aoMudarPeriodo({ start, end }: DatesSetArg) {
    void carregar({ de: dataDe(start), ate: dataDe(end) });
  }

  function aoAcionar({ event }: EventClickArg) {
    const { inicio, agendamento } = event.extendedProps as {
      inicio: string;
      agendamento?: Agendamento;
    };
    if (agendamento) aoAcionarOcupado?.(agendamento);
    else if (event.classNames.includes("livre")) aoAcionarLivre?.(inicio);
  }

  return (
    <section className="cartao" aria-labelledby="titulo-grade">
      <h2 id="titulo-grade" tabIndex={-1}>
        Agenda de {profissional.nome}
      </h2>
      {agenda && agenda.intervalos.length === 0 ? (
        <p>
          Este profissional ainda não tem expediente.{" "}
          <Link href="/agenda/expediente">Configurar expediente</Link>
        </p>
      ) : null}
      {erro ? (
        <div className="linha">
          <p className="erro" role="alert">
            {erro}
          </p>
          <button
            className="btn"
            type="button"
            disabled={carregando}
            onClick={() => periodo.current && void carregar(periodo.current)}
          >
            Tentar novamente
          </button>
        </div>
      ) : null}
      <p className="dica" aria-live="polite">
        {carregando ? "Atualizando a agenda…" : ""}
      </p>
      <div className="grade">
        <FullCalendar
          key={montagem}
          plugins={[timeGridPlugin, listPlugin]}
          locale={ptBr}
          timeZone="UTC"
          now={relogio.agora}
          nowIndicator
          allDaySlot={false}
          slotDuration="00:30:00"
          slotMinTime="00:00:00"
          slotMaxTime="24:00:00"
          scrollTime="07:00:00"
          height="75vh"
          initialView="timeGridWeek"
          headerToolbar={{
            left: "prev,today,next",
            center: "title",
            right: "timeGridWeek,timeGridDay,listWeek",
          }}
          buttonHints={{ prev: "Período anterior", next: "Próximo período" }}
          viewHint="Ver em: $0"
          eventTimeFormat={{ hour: "2-digit", minute: "2-digit" }}
          views={{ timeGridWeek: { displayEventEnd: false } }}
          businessHours={expediente}
          events={eventos}
          datesSet={aoMudarPeriodo}
          eventClick={aoAcionar}
        />
      </div>
    </section>
  );
}

// O FullCalendar lê `now` como texto só na primeira vez; como função, acompanha o relógio da API.
function criarRelogio() {
  let desvio = emUtc(agoraEmSaoPaulo()) - Date.now();
  return {
    agora: () => new Date(Date.now() + desvio),
    acertar(agora: string): boolean {
      const anterior = desvio;
      desvio = emUtc(agora) - Date.now();
      return Math.abs(desvio - anterior) > DIFERENCA_TOLERADA;
    },
  };
}

function agoraEmSaoPaulo(): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  })
    .format(new Date())
    .replace(" ", "T");
}

function emUtc(momento: string): number {
  return Date.parse(`${momento}Z`);
}

function dataDe(data: Date): string {
  return data.toISOString().slice(0, 10);
}

function horasDeExpediente(agenda: Agenda | null) {
  if (!agenda) return false;
  // sem nenhum intervalo, uma regra sem dia mantém a semana toda sombreada
  if (agenda.intervalos.length === 0) return [{ daysOfWeek: [] }];
  return agenda.intervalos.map(({ diaSemana, inicio, fim }) => ({
    daysOfWeek: [diaSemana],
    startTime: inicio,
    endTime: fim,
  }));
}
