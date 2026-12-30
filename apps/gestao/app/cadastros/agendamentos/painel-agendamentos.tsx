"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  agendarPacienteNoSlot,
  atribuirMedicoPeriodo,
  listarMedicosAgendamento,
  listarPacientes,
  listarSlotsAgendamento,
  listarUnidades,
  removerMedicoDoSlot,
  salvarLoteAgendamento,
  type MedicoAgendamento,
  type Paciente,
  type SlotAgendamento,
  type Unidade,
} from "@todasaude/api-client";
import { SEM_PERMISSAO, urlDaApiPublica, useSessao } from "../profissionais/acesso";
import { esquecerToken } from "../profissionais/sessao";
import {
  DURACOES_CONSULTA,
  ESPECIALIDADES_AGENDAMENTO,
  calcularKpisSlots,
  dataIsoHoje,
  datasUnicasOrdenadas,
  filtrarMedicos,
  filtrarPacientes,
  formatarCpf,
  formatarDataBR,
  gerarDatasNoPeriodo,
  rotuloDataChip,
  statusDiaCalendario,
} from "./logica";

type Aba = "gestao-agenda" | "agendar-paciente";

type ToastItem = {
  id: number;
  mensagem: string;
  tipo: "success" | "error" | "info";
};

type TooltipMedico = {
  nome: string;
  crm: string;
  horario: string;
  especialidade: string;
  x: number;
  y: number;
};

const CHAVE_CONTEXTO = "todasaude.gestao.agendamentos.contexto";

function lerContextoGuardado(): { unidadeId?: string; especialidade?: string } {
  if (typeof window === "undefined") return {};
  try {
    const bruto = window.sessionStorage.getItem(CHAVE_CONTEXTO);
    if (!bruto) return {};
    return JSON.parse(bruto) as { unidadeId?: string; especialidade?: string };
  } catch {
    return {};
  }
}

function gravarContexto(unidadeId: string, especialidade: string) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      CHAVE_CONTEXTO,
      JSON.stringify({ unidadeId, especialidade }),
    );
  } catch {
    /* storage indisponível */
  }
}

export function PainelAgendamentos({ aba }: { aba: Aba }) {
  const { sessao } = useSessao();
  const ehModoAgendar = aba === "agendar-paciente";

  const hojeIso = useMemo(() => dataIsoHoje(0), []);
  const amanhaIso = useMemo(() => dataIsoHoje(1), []);
  const mais3Iso = useMemo(() => dataIsoHoje(3), []);

  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [unidadeId, setUnidadeId] = useState("");
  const [especialidade, setEspecialidade] = useState<string>(ESPECIALIDADES_AGENDAMENTO[0]);

  const [medicos, setMedicos] = useState<MedicoAgendamento[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [slots, setSlots] = useState<SlotAgendamento[]>([]);

  const [carregandoBase, setCarregandoBase] = useState(true);
  const [carregandoSlots, setCarregandoSlots] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [negado, setNegado] = useState(false);

  // Período e horários (Aba Criar Horário / Add Médico)
  const [dataInicio, setDataInicio] = useState(hojeIso);
  const [dataFim, setDataFim] = useState(mais3Iso);
  const [excluirSabado, setExcluirSabado] = useState(false);
  const [excluirDomingo, setExcluirDomingo] = useState(false);
  const [horaInicio, setHoraInicio] = useState("08:00");
  const [horaFim, setHoraFim] = useState("17:00");
  const [duracaoMin, setDuracaoMin] = useState<number>(30);
  const [buscaMedico, setBuscaMedico] = useState("");
  const [medicoSelecionadoId, setMedicoSelecionadoId] = useState("");

  // Navegação da grade
  const [dataSelecionada, setDataSelecionada] = useState(hojeIso);
  const chipAtivoRef = useRef<HTMLButtonElement | null>(null);

  // Calendário mensal (Aba Agendar Paciente)
  const [calendarioAberto, setCalendarioAberto] = useState(false);
  const [mesCalendario, setMesCalendario] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const btnCalendarioRef = useRef<HTMLButtonElement | null>(null);

  // Modal Agendar Paciente
  const [slotModal, setSlotModal] = useState<SlotAgendamento | null>(null);
  const [buscaPaciente, setBuscaPaciente] = useState("");
  const [pacienteSelecionadoId, setPacienteSelecionadoId] = useState("");

  // Tooltip de médico e toasts
  const [tooltip, setTooltip] = useState<TooltipMedico | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeq = useRef(0);

  const mostrarToast = useCallback(
    (mensagem: string, tipo: ToastItem["tipo"] = "success") => {
      const id = ++toastSeq.current;
      setToasts((atual) => [...atual, { id, mensagem, tipo }]);
      window.setTimeout(() => {
        setToasts((atual) => atual.filter((item) => item.id !== id));
      }, 3600);
    },
    [],
  );

  // Fecha popover do calendário ao clicar fora
  useEffect(() => {
    if (!calendarioAberto) return;
    const aoClicar = (evento: MouseEvent) => {
      const alvo = evento.target as Node;
      if (
        popoverRef.current?.contains(alvo) ||
        btnCalendarioRef.current?.contains(alvo)
      ) {
        return;
      }
      setCalendarioAberto(false);
    };
    document.addEventListener("mousedown", aoClicar);
    return () => document.removeEventListener("mousedown", aoClicar);
  }, [calendarioAberto]);

  // Carrega unidades e pacientes iniciais
  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    const token = sessao.token;
    const api = urlDaApiPublica();
    setCarregandoBase(true);
    setErroGeral(null);

    void Promise.all([
      listarUnidades(api, token),
      listarPacientes(api, token, { situacao: "ativo" }),
    ]).then(([resUnidades, resPacientes]) => {
      if (!ativo) return;
      setCarregandoBase(false);

      if (!resUnidades.ok) {
        if (resUnidades.status === 401) {
          esquecerToken();
          setErroGeral("Sessão inválida.");
        } else if (resUnidades.status === 403) {
          setNegado(true);
        } else {
          setErroGeral(resUnidades.mensagem);
        }
        return;
      }

      setUnidades(resUnidades.corpo);
      const salvo = lerContextoGuardado();
      const unidadeValida = resUnidades.corpo.find((u) => u.id === salvo.unidadeId);
      const inicialUnidade = unidadeValida?.id ?? resUnidades.corpo[0]?.id ?? "";
      const inicialEsp = salvo.especialidade || ESPECIALIDADES_AGENDAMENTO[0];
      setUnidadeId(inicialUnidade);
      setEspecialidade(inicialEsp);

      if (resPacientes.ok) {
        setPacientes(resPacientes.corpo);
      }
    });

    return () => {
      ativo = false;
    };
  }, [sessao]);

  // Carrega médicos do cliente da unidade ativa
  useEffect(() => {
    if (sessao.estado !== "token" || !unidadeId) return;
    let ativo = true;
    void listarMedicosAgendamento(urlDaApiPublica(), sessao.token, { unidadeId }).then(
      (res) => {
        if (!ativo) return;
        if (res.ok) {
          setMedicos(res.corpo);
        } else if (res.status === 403) {
          setNegado(true);
        }
      },
    );
    return () => {
      ativo = false;
    };
  }, [sessao, unidadeId]);

  const recarregarSlots = useCallback(
    async (unidadeAlvo = unidadeId, espAlvo = especialidade, dataPreferida?: string) => {
      if (sessao.estado !== "token" || !unidadeAlvo || !espAlvo) return;
      setCarregandoSlots(true);
      const res = await listarSlotsAgendamento(urlDaApiPublica(), sessao.token, {
        unidadeId: unidadeAlvo,
        especialidade: espAlvo,
      });
      setCarregandoSlots(false);
      if (!res.ok) {
        if (res.status === 401) {
          esquecerToken();
          setErroGeral("Sessão inválida.");
        } else if (res.status === 403) {
          setNegado(true);
        } else {
          mostrarToast(res.mensagem, "error");
        }
        return;
      }
      setSlots(res.corpo);
      const unicas = datasUnicasOrdenadas(res.corpo);
      if (dataPreferida) {
        setDataSelecionada(dataPreferida);
      } else if (!ehModoAgendar && unicas.length > 0) {
        setDataSelecionada((atual) => (unicas.includes(atual) ? atual : unicas[0]!));
      }
    },
    [sessao, unidadeId, especialidade, ehModoAgendar, mostrarToast],
  );

  // Recarrega slots ao mudar unidade ou especialidade
  useEffect(() => {
    if (!unidadeId || !especialidade || sessao.estado !== "token") return;
    gravarContexto(unidadeId, especialidade);
    void recarregarSlots(unidadeId, especialidade);
  }, [unidadeId, especialidade, sessao, recarregarSlots]);

  // Mantém o chip ativo visível na barra horizontal
  useEffect(() => {
    if (ehModoAgendar) return;
    chipAtivoRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [dataSelecionada, ehModoAgendar, slots]);

  const unidadeAtiva = useMemo(
    () => unidades.find((u) => u.id === unidadeId) ?? null,
    [unidades, unidadeId],
  );

  const datasNoPeriodo = useMemo(
    () => gerarDatasNoPeriodo(dataInicio, dataFim, excluirSabado, excluirDomingo),
    [dataInicio, dataFim, excluirSabado, excluirDomingo],
  );

  const textoExclusao = useMemo(() => {
    const partes: string[] = [];
    if (excluirSabado) partes.push("sábados");
    if (excluirDomingo) partes.push("domingos");
    return partes.length > 0 ? ` (excluindo ${partes.join(" e ")})` : "";
  }, [excluirSabado, excluirDomingo]);

  const medicosFiltrados = useMemo(
    () => filtrarMedicos(medicos, buscaMedico),
    [medicos, buscaMedico],
  );

  const pacientesDoCliente = useMemo(() => {
    if (!unidadeAtiva) return pacientes;
    return pacientes.filter((p) => p.clienteId === unidadeAtiva.clienteId);
  }, [pacientes, unidadeAtiva]);

  const pacientesFiltrados = useMemo(
    () => filtrarPacientes(pacientesDoCliente, buscaPaciente),
    [pacientesDoCliente, buscaPaciente],
  );

  const kpis = useMemo(() => calcularKpisSlots(slots), [slots]);
  const datasDisponiveis = useMemo(() => datasUnicasOrdenadas(slots), [slots]);
  const indiceDataAtual = datasDisponiveis.indexOf(dataSelecionada);

  const slotsDoDia = useMemo(
    () =>
      slots
        .filter((s) => s.data === dataSelecionada)
        .sort((a, b) => a.horario.localeCompare(b.horario)),
    [slots, dataSelecionada],
  );

  function mudarPaginaData(delta: number) {
    if (datasDisponiveis.length === 0) return;
    const proximo = indiceDataAtual + delta;
    if (proximo >= 0 && proximo < datasDisponiveis.length) {
      setDataSelecionada(datasDisponiveis[proximo]!);
    }
  }

  async function aoSalvarOuAtualizarLote() {
    if (sessao.estado !== "token" || !unidadeId || ocupado) return;
    if (datasNoPeriodo.length === 0) {
      mostrarToast("Informe um período válido (Data de Início até Data de Término).", "error");
      return;
    }
    if (horaInicio >= horaFim) {
      mostrarToast("O horário de início deve ser anterior ao término.", "error");
      return;
    }

    setOcupado(true);
    const res = await salvarLoteAgendamento(urlDaApiPublica(), sessao.token, {
      unidadeId,
      especialidade,
      dataInicio,
      dataFim,
      excluirSabado,
      excluirDomingo,
      horaInicio,
      horaFim,
      duracaoMin,
      medicoId: medicoSelecionadoId || null,
    });
    setOcupado(false);

    if (!res.ok) {
      mostrarToast(res.mensagem, "error");
      return;
    }

    const { diasCriados, diasAtualizados, datas } = res.corpo;
    const semMed = !medicoSelecionadoId ? " (sem médico / médicos anteriores removidos)" : "";
    if (diasAtualizados > 0 && diasCriados > 0) {
      mostrarToast(
        `Agenda atualizada em ${diasAtualizados} dia(s) e criada em ${diasCriados} novo(s) dia(s)${semMed}!`,
        "success",
      );
    } else if (diasAtualizados > 0) {
      mostrarToast(`Agenda atualizada com sucesso em ${diasAtualizados} dia(s)${semMed}!`, "success");
    } else {
      mostrarToast(
        `Novos horários criados em ${diasCriados} dia(s) com sucesso${!medicoSelecionadoId ? " (Atendimento Livre)" : ""}!`,
        "success",
      );
    }
    await recarregarSlots(unidadeId, especialidade, datas[0]);
  }

  async function aoAdicionarMedicoPeriodo() {
    if (sessao.estado !== "token" || !unidadeId || ocupado) return;
    if (datasNoPeriodo.length === 0) {
      mostrarToast("Informe um período válido (Data de Início até Data de Término).", "error");
      return;
    }
    if (!medicoSelecionadoId) {
      mostrarToast("Selecione um médico na lista de busca.", "error");
      return;
    }
    const medico = medicos.find((m) => m.id === medicoSelecionadoId);
    setOcupado(true);
    const res = await atribuirMedicoPeriodo(urlDaApiPublica(), sessao.token, {
      unidadeId,
      especialidade,
      dataInicio,
      dataFim,
      excluirSabado,
      excluirDomingo,
      horaInicio,
      horaFim,
      duracaoMin,
      medicoId: medicoSelecionadoId,
    });
    setOcupado(false);

    if (!res.ok) {
      mostrarToast(res.mensagem, "error");
      return;
    }
    const { totalDias, slotsAtualizados, slotsCriados, datas } = res.corpo;
    const totalAfetados = slotsAtualizados + slotsCriados;
    mostrarToast(
      `${medico?.nome ?? "Médico"} adicionado no período (${totalDias} dia(s), ${totalAfetados} horário(s))!`,
      "success",
    );
    await recarregarSlots(unidadeId, especialidade, datas[0]);
  }

  async function aoRemoverMedicoSlot(slot: SlotAgendamento) {
    if (sessao.estado !== "token" || !slot.medicoId || ocupado) return;
    const nomeAntigo = slot.medicoNome ?? "Médico";
    setTooltip(null);
    setOcupado(true);
    const res = await removerMedicoDoSlot(urlDaApiPublica(), sessao.token, slot.id);
    setOcupado(false);
    if (!res.ok) {
      mostrarToast(res.mensagem, "error");
      return;
    }
    setSlots((atual) => atual.map((s) => (s.id === res.corpo.id ? res.corpo : s)));
    mostrarToast(`${nomeAntigo} removido do horário das ${slot.horario}.`, "info");
  }

  function abrirModalAgendar(slot: SlotAgendamento) {
    if (!ehModoAgendar) return;
    setSlotModal(slot);
    setBuscaPaciente("");
    setPacienteSelecionadoId(slot.pacienteId ?? "");
  }

  async function aoAprovarAgendamento(pacienteAlvoId: string | null) {
    if (sessao.estado !== "token" || !slotModal || ocupado) return;
    if (pacienteAlvoId === "") {
      mostrarToast("Por favor, selecione um paciente na lista.", "error");
      return;
    }
    setOcupado(true);
    const res = await agendarPacienteNoSlot(
      urlDaApiPublica(),
      sessao.token,
      slotModal.id,
      pacienteAlvoId,
    );
    setOcupado(false);
    if (!res.ok) {
      mostrarToast(res.mensagem, "error");
      return;
    }
    setSlots((atual) => atual.map((s) => (s.id === res.corpo.id ? res.corpo : s)));
    setSlotModal(null);
    if (pacienteAlvoId) {
      mostrarToast(
        `Consulta agendada para ${res.corpo.pacienteNome ?? "paciente"} às ${res.corpo.horario}!`,
        "success",
      );
    } else {
      mostrarToast(`Agendamento removido do horário das ${res.corpo.horario}.`, "info");
    }
  }

  function abrirOuFecharCalendario() {
    setCalendarioAberto((aberto) => {
      const proximo = !aberto;
      if (proximo && dataSelecionada) {
        const [y, m] = dataSelecionada.split("-").map(Number);
        if (y && m) setMesCalendario(new Date(y, m - 1, 1));
      }
      return proximo;
    });
  }

  function mostrarTooltip(
    evento: React.MouseEvent<HTMLDivElement>,
    slot: SlotAgendamento,
  ) {
    if (!slot.medicoNome) return;
    const offset = 15;
    let x = evento.clientX + offset;
    let y = evento.clientY + offset;
    if (x + 260 > window.innerWidth) x = evento.clientX - 270;
    if (y + 135 > window.innerHeight) y = evento.clientY - 140;
    setTooltip({
      nome: slot.medicoNome,
      crm: slot.medicoCrm ? `CRM ${slot.medicoCrm}` : "CRM não informado",
      horario: slot.horario,
      especialidade: slot.especialidade,
      x,
      y,
    });
  }

  // Cálculo dos dias do mês no popover do calendário
  const diasCalendario = useMemo(() => {
    const ano = mesCalendario.getFullYear();
    const mes = mesCalendario.getMonth();
    const primeiroDiaSemana = new Date(ano, mes, 1).getDay();
    const diasNoMes = new Date(ano, mes + 1, 0).getDate();
    const itens: ({ tipo: "vazio"; key: string } | { tipo: "dia"; dia: number; iso: string })[] =
      [];
    for (let i = 0; i < primeiroDiaSemana; i++) {
      itens.push({ tipo: "vazio", key: `v-${i}` });
    }
    for (let d = 1; d <= diasNoMes; d++) {
      const iso = `${ano}-${String(mes + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      itens.push({ tipo: "dia", dia: d, iso });
    }
    return itens;
  }, [mesCalendario]);

  const tituloMes = useMemo(
    () => mesCalendario.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
    [mesCalendario],
  );

  if (sessao.estado === "falha") return <p>Sessão inválida.</p>;
  if (negado) return <p>{SEM_PERMISSAO}</p>;
  if (sessao.estado !== "token" || carregandoBase) {
    return (
      <div className="panel">
        <p className="text-sm text-slate-500">Carregando módulo de agendamentos…</p>
      </div>
    );
  }
  if (erroGeral) {
    return (
      <div className="panel">
        <p className="text-sm font-medium text-rose-700">{erroGeral}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-sm">
      {/* CABEÇALHO SUPERIOR — Hierarquia rígida: Linha 1 (Título + 2 KPIs) -> Linha 2 (Filtros) */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
        <div className="flex flex-col gap-4">
          {/* Linha Superior: Título + apenas 2 KPIs */}
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <div className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-500">
                <span className="rounded bg-sky-100 px-2 py-0.5 font-semibold text-sky-700">
                  GESTÃO
                </span>
                <span>&gt;</span>
                <span>Agendamentos</span>
              </div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {ehModoAgendar ? "Agendar Paciente" : "Criar Horário / Adicionar Médico"}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div
                data-testid="kpi-total-slots"
                className="flex min-w-[175px] items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 shadow-sm"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
                  <IconeCalendario />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Total de Slots
                  </p>
                  <p className="text-xl font-bold leading-tight text-slate-900">
                    {kpis.totalSlots}
                  </p>
                </div>
              </div>

              <div
                data-testid="kpi-atendimento-livre"
                className="flex min-w-[185px] items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 shadow-sm"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                  <IconeRelogio />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                    Atendimento Livre
                  </p>
                  <p className="text-xl font-bold leading-tight text-amber-800">
                    {kpis.atendimentoLivre}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Linha Inferior: Filtros de Contexto Global */}
          <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3.5">
            <div className="flex flex-1 flex-col sm:flex-none">
              <label
                htmlFor="globalUnitSelect"
                className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                Unidade de Atendimento
              </label>
              <select
                id="globalUnitSelect"
                value={unidadeId}
                onChange={(e) => setUnidadeId(e.target.value)}
                className="min-w-[230px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-800 focus:border-sky-500 focus:ring-2 focus:ring-sky-500"
              >
                {unidades.length === 0 ? (
                  <option value="">Nenhuma unidade cadastrada</option>
                ) : null}
                {unidades.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-1 flex-col sm:flex-none">
              <label
                htmlFor="globalSpecialtySelect"
                className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                Especialidade
              </label>
              <select
                id="globalSpecialtySelect"
                value={especialidade}
                onChange={(e) => setEspecialidade(e.target.value)}
                className="min-w-[210px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-800 focus:border-sky-500 focus:ring-2 focus:ring-sky-500"
              >
                {ESPECIALIDADES_AGENDAMENTO.map((esp) => (
                  <option key={esp} value={esp}>
                    {esp}
                  </option>
                ))}
              </select>
            </div>

            <div className="ml-auto hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 md:flex">
              <IconeCadeado />
              <span>
                Unidade e Especialidade acima definem o contexto fixo dos modais e da agenda.
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* CONTEÚDO SCROLLÁVEL */}
      <main className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
        {/* Banner Informativo Dinâmico */}
        <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
            <IconeInfo />
          </div>
          <div className="text-sm text-sky-900">
            <strong className="font-semibold">
              {ehModoAgendar ? "Agendamento de Paciente: " : "Tela Unificada de Agenda: "}
            </strong>
            <span>
              {ehModoAgendar
                ? "Clique no ícone de calendário abaixo para escolher um dia (verde = horários disponíveis; vermelho = ocupado ou sem agenda). Unidade e Especialidade vêm travadas conforme o filtro superior."
                : 'Selecione a Data de Início e a Data de Término no card "Período da Agenda", configure os horários e vincule um médico (opcional). Se alguma data já existir, os horários serão atualizados sem duplicação.'}
            </span>
          </div>
        </div>

        {/* TELA UNIFICADA: CRIAR HORÁRIO / ADICIONAR MÉDICO */}
        {!ehModoAgendar ? (
          <section
            aria-label="Criar ou atualizar horários e adicionar médico"
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-4">
              <div className="flex items-center gap-2.5 text-slate-800">
                <span className="text-sky-600">
                  <IconeCalendario />
                </span>
                <h2 className="text-base font-semibold">
                  Criar / Atualizar Horários e Adicionar Médico
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1">
                  <IconeCadeado />
                  Unidade: <strong>{unidadeAtiva?.nome ?? "—"}</strong>
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1">
                  <IconeCadeado />
                  Especialidade: <strong>{especialidade}</strong>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
              {/* Coluna Esquerda: Card 1 (Período da Agenda ACIMA) + Card 2 (Horário e Duração ABAIXO) */}
              <div className="space-y-4 lg:col-span-6">
                {/* Card 1: Período da Agenda */}
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                      Período da Agenda
                    </h3>
                    <span
                      data-testid="badge-dias-periodo"
                      className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-800"
                    >
                      {datasNoPeriodo.length === 1
                        ? "1 dia selecionado"
                        : `${datasNoPeriodo.length} dias selecionados`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="genStartDate"
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Data de Início *
                      </label>
                      <input
                        id="genStartDate"
                        type="date"
                        value={dataInicio}
                        onChange={(e) => setDataInicio(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 shadow-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="genEndDate"
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Data de Término *
                      </label>
                      <input
                        id="genEndDate"
                        type="date"
                        value={dataFim}
                        onChange={(e) => setDataFim(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 shadow-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <label className="inline-flex cursor-pointer select-none items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:border-sky-400">
                      <input
                        id="excludeSaturday"
                        type="checkbox"
                        checked={excluirSabado}
                        onChange={(e) => setExcluirSabado(e.target.checked)}
                        className="h-4 w-4 cursor-pointer rounded border-slate-300 text-sky-600"
                      />
                      <span>Não incluir Sábado</span>
                    </label>
                    <label className="inline-flex cursor-pointer select-none items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:border-sky-400">
                      <input
                        id="excludeSunday"
                        type="checkbox"
                        checked={excluirDomingo}
                        onChange={(e) => setExcluirDomingo(e.target.checked)}
                        className="h-4 w-4 cursor-pointer rounded border-slate-300 text-sky-600"
                      />
                      <span>Não incluir Domingo</span>
                    </label>
                  </div>

                  <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span>
                      {datasNoPeriodo.length === 1
                        ? "1 dia válido"
                        : `${datasNoPeriodo.length} dias válidos`}{" "}
                      no período{textoExclusao}.
                    </span>
                  </p>
                </div>

                {/* Card 2: Horário e Duração da Consulta */}
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Horário e Duração da Consulta
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="genStartTime"
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Início *
                      </label>
                      <input
                        id="genStartTime"
                        type="time"
                        value={horaInicio}
                        onChange={(e) => setHoraInicio(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm font-medium shadow-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="genEndTime"
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Término *
                      </label>
                      <input
                        id="genEndTime"
                        type="time"
                        value={horaFim}
                        onChange={(e) => setHoraFim(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm font-medium shadow-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="genDuration"
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Duração *
                      </label>
                      <select
                        id="genDuration"
                        value={duracaoMin}
                        onChange={(e) => setDuracaoMin(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm font-medium shadow-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500"
                      >
                        {DURACOES_CONSULTA.map((d) => (
                          <option key={d} value={d}>
                            {d} min
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Coluna Direita: Card 3 (Médico Opcional + Ações) */}
              <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 lg:col-span-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="calDoctorSearchInput"
                      className="text-xs font-bold uppercase tracking-wider text-slate-700"
                    >
                      Médico (Opcional)
                    </label>
                    <button
                      type="button"
                      onClick={() => setMedicoSelecionadoId("")}
                      className="text-[11px] font-medium text-slate-500 transition-colors hover:text-rose-600"
                    >
                      Deixar Atendimento Livre
                    </button>
                  </div>

                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-3 text-slate-400">
                      <IconeBusca />
                    </span>
                    <input
                      id="calDoctorSearchInput"
                      type="text"
                      value={buscaMedico}
                      onChange={(e) => setBuscaMedico(e.target.value)}
                      placeholder="Buscar por Nome, CPF ou CRM..."
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm shadow-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div className="mt-2 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-inner">
                    {medicosFiltrados.length === 0 ? (
                      <div className="p-3 text-center text-xs text-slate-500">
                        Nenhum médico encontrado.
                      </div>
                    ) : (
                      medicosFiltrados.map((doc) => {
                        const selecionado = doc.id === medicoSelecionadoId;
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => setMedicoSelecionadoId(doc.id)}
                            className={`flex w-full items-center justify-between px-3.5 py-2 text-left transition-colors ${
                              selecionado
                                ? "border-l-4 border-sky-600 bg-sky-50"
                                : "hover:bg-slate-50"
                            }`}
                          >
                            <div>
                              <p className="text-sm font-semibold text-slate-800">{doc.nome}</p>
                              <p className="text-[11px] text-slate-500">
                                CPF: {formatarCpf(doc.cpf)} • CRM: {doc.crm || "—"}
                              </p>
                            </div>
                            {selecionado ? (
                              <span className="text-sky-600">
                                <IconeCheck />
                              </span>
                            ) : null}
                          </button>
                        );
                      })
                    )}
                  </div>

                  <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                    <span className="mt-0.5 shrink-0">
                      <IconeInfo />
                    </span>
                    <span>
                      Ao salvar/atualizar um período <strong>sem médico selecionado</strong>,
                      qualquer médico vinculado anteriormente nesses dias será removido (os
                      pacientes já agendados serão mantidos).
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={ocupado || !unidadeId}
                    onClick={() => void aoSalvarOuAtualizarLote()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-sky-700 disabled:opacity-50"
                  >
                    <span>Salvar / Atualizar Agenda</span>
                  </button>
                  <button
                    type="button"
                    disabled={ocupado || !unidadeId}
                    onClick={() => void aoAdicionarMedicoPeriodo()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-800 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-900 disabled:opacity-50"
                  >
                    <span>Adicionar Médico ao Período</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* GRADE DE HORÁRIOS DA AGENDA */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-6 py-4 lg:flex-row lg:items-center">
            <h2 className="text-base font-semibold text-slate-800">
              Grade de Horários da Agenda
            </h2>
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full bg-amber-400" /> Livre (Sem médico)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full bg-sky-500" /> Com Médico
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full bg-emerald-500" /> Paciente Agendado
              </span>
            </div>
          </div>

          {/* Barra de Datas: Chips com < e > na aba Gestão OU Calendário Popover na aba Agendar Paciente */}
          {!ehModoAgendar ? (
            <div className="flex items-center border-b border-slate-100 bg-white px-6 py-3.5">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <button
                  type="button"
                  aria-label="Data anterior"
                  title="Data anterior"
                  disabled={indiceDataAtual <= 0}
                  onClick={() => mudarPaginaData(-1)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 shadow-sm transition-colors hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  &lt;
                </button>

                <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto scroll-smooth pb-1 sm:pb-0">
                  {datasDisponiveis.length === 0 ? (
                    <span className="text-xs text-slate-400">
                      Nenhuma data cadastrada para {unidadeAtiva?.nome ?? "esta unidade"} /{" "}
                      {especialidade}.
                    </span>
                  ) : (
                    datasDisponiveis.map((dIso) => {
                      const ativa = dIso === dataSelecionada;
                      return (
                        <button
                          key={dIso}
                          ref={ativa ? chipAtivoRef : null}
                          type="button"
                          onClick={() => setDataSelecionada(dIso)}
                          className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs transition-colors ${
                            ativa
                              ? "bg-sky-600 font-semibold text-white shadow-sm"
                              : "bg-slate-100 font-medium text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          {rotuloDataChip(dIso, hojeIso, amanhaIso)}
                        </button>
                      );
                    })
                  )}
                </div>

                <button
                  type="button"
                  aria-label="Próxima data"
                  title="Próxima data"
                  disabled={
                    indiceDataAtual === -1 || indiceDataAtual >= datasDisponiveis.length - 1
                  }
                  onClick={() => mudarPaginaData(1)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 shadow-sm transition-colors hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  &gt;
                </button>
              </div>
            </div>
          ) : (
            <div className="border-b border-slate-100 bg-white px-6 py-3.5">
              <div className="relative inline-block">
                <button
                  ref={btnCalendarioRef}
                  type="button"
                  aria-label="Selecionar data no calendário"
                  onClick={abrirOuFecharCalendario}
                  className="flex items-center gap-3 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:border-sky-400 hover:bg-sky-50"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white shadow-sm">
                    <IconeCalendario />
                  </span>
                  <span>{rotuloDataChip(dataSelecionada, hojeIso, amanhaIso)}</span>
                  <span className="ml-1 text-xs text-slate-400">▾</span>
                </button>

                {calendarioAberto ? (
                  <div
                    ref={popoverRef}
                    role="dialog"
                    aria-label="Calendário de disponibilidade"
                    className="absolute left-0 z-30 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <button
                        type="button"
                        aria-label="Mês anterior"
                        onClick={() =>
                          setMesCalendario(
                            (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1),
                          )
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                      >
                        &lt;
                      </button>
                      <span className="text-sm font-bold capitalize text-slate-800">
                        {tituloMes}
                      </span>
                      <button
                        type="button"
                        aria-label="Próximo mês"
                        onClick={() =>
                          setMesCalendario(
                            (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1),
                          )
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                      >
                        &gt;
                      </button>
                    </div>

                    <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400">
                      <span>Dom</span>
                      <span>Seg</span>
                      <span>Ter</span>
                      <span>Qua</span>
                      <span>Qui</span>
                      <span>Sex</span>
                      <span>Sáb</span>
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                      {diasCalendario.map((item) => {
                        if (item.tipo === "vazio") {
                          return <div key={item.key} />;
                        }
                        const status = statusDiaCalendario(slots, item.iso);
                        const selecionada = item.iso === dataSelecionada;
                        const livre = status === "disponivel";
                        const classeDia = livre
                          ? selecionada
                            ? "bg-emerald-600 text-white ring-2 ring-emerald-700 ring-offset-1 font-bold shadow-sm"
                            : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 font-semibold"
                          : selecionada
                            ? "bg-rose-600 text-white ring-2 ring-rose-700 ring-offset-1 font-bold shadow-sm"
                            : "bg-rose-100 text-rose-700 hover:bg-rose-200 font-semibold";
                        return (
                          <button
                            key={item.iso}
                            type="button"
                            data-date={item.iso}
                            data-status={status}
                            title={
                              livre
                                ? "Horários disponíveis para agendamento"
                                : status === "ocupado"
                                  ? "Todos os horários ocupados"
                                  : "Sem agenda para esta data"
                            }
                            onClick={() => {
                              setDataSelecionada(item.iso);
                              setCalendarioAberto(false);
                            }}
                            className={`mx-auto h-9 w-9 rounded-xl text-xs transition-all ${classeDia}`}
                          >
                            {item.dia}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] font-medium text-slate-600">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Horário livre
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Ocupado / Sem
                        agenda
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* Grid de Horários da Data Selecionada */}
          <div className="max-h-[540px] overflow-y-auto p-6">
            {carregandoSlots ? (
              <p className="py-8 text-center text-sm text-slate-500">Carregando horários…</p>
            ) : slotsDoDia.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                <p className="font-medium text-slate-600">
                  Nenhum horário disponível para {unidadeAtiva?.nome ?? "esta unidade"} •{" "}
                  {especialidade} em {formatarDataBR(dataSelecionada)}.
                </p>
                <p className="mt-1 text-xs">
                  Altere os filtros acima ou crie novos horários na aba &quot;Criar Horário / Add
                  Médico&quot;.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {slotsDoDia.map((slot) => {
                  const temPaciente = Boolean(slot.pacienteId);
                  const temMedico = Boolean(slot.medicoId);
                  const estiloCard = temPaciente
                    ? "border-emerald-200 bg-emerald-50/40"
                    : temMedico
                      ? "border-sky-200 bg-sky-50/40"
                      : "border-amber-200 bg-amber-50/40";
                  const badgeClasse = temPaciente
                    ? "bg-emerald-100 text-emerald-800"
                    : temMedico
                      ? "bg-sky-100 text-sky-800"
                      : "bg-amber-100 text-amber-800";
                  const badgeTexto = temPaciente
                    ? "Agendado"
                    : temMedico
                      ? "Com Médico"
                      : "Livre";

                  return (
                    <div
                      key={slot.id}
                      data-testid={`slot-card-${slot.horario}`}
                      onClick={() => {
                        if (ehModoAgendar) abrirModalAgendar(slot);
                      }}
                      className={`flex flex-col justify-between gap-3 rounded-xl border p-4 shadow-sm transition-all ${estiloCard} ${
                        ehModoAgendar
                          ? "cursor-pointer hover:border-emerald-400 hover:shadow-md"
                          : "cursor-default"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-lg font-bold text-slate-900">
                              {slot.horario}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeClasse}`}
                            >
                              {badgeTexto}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs font-medium text-slate-500">
                            {slot.especialidade}
                          </p>
                        </div>

                        {temMedico ? (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <div
                              data-testid={`doctor-icon-${slot.horario}`}
                              className="relative inline-flex h-8 w-8 cursor-help items-center justify-center rounded-full bg-sky-600 text-white shadow-sm"
                              onMouseEnter={(e) => mostrarTooltip(e, slot)}
                              onMouseMove={(e) => mostrarTooltip(e, slot)}
                              onMouseLeave={() => setTooltip(null)}
                            >
                              <IconeMedico />
                            </div>
                            <button
                              type="button"
                              disabled={ocupado}
                              title="Remover médico deste horário"
                              aria-label="Remover médico"
                              onClick={(e) => {
                                e.stopPropagation();
                                void aoRemoverMedicoSlot(slot);
                              }}
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-xs font-bold text-rose-600 shadow-sm transition-colors hover:border-rose-600 hover:bg-rose-600 hover:text-white disabled:opacity-40"
                            >
                              ×
                            </button>
                          </div>
                        ) : (
                          <div
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-slate-500"
                            title="Sem médico (Atendimento Livre)"
                          >
                            <IconeUsuario />
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5 border-t border-slate-200/70 pt-2 text-xs">
                        <div className="flex items-center gap-1.5 truncate text-slate-700">
                          <span className="shrink-0 text-sky-600">
                            <IconeEstetoscopio />
                          </span>
                          <span
                            className={`truncate ${
                              temMedico ? "font-semibold" : "italic text-slate-400"
                            }`}
                          >
                            {slot.medicoNome ?? "Atendimento Livre"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 truncate text-slate-700">
                          <span className="shrink-0 text-emerald-600">
                            <IconePaciente />
                          </span>
                          <span
                            className={`truncate ${
                              temPaciente ? "font-semibold text-emerald-800" : "text-slate-400"
                            }`}
                          >
                            {slot.pacienteNome ?? "Nenhum paciente"}
                          </span>
                        </div>
                      </div>

                      {ehModoAgendar ? (
                        <div className="flex items-center justify-between pt-1 text-[11px] font-semibold text-emerald-700">
                          <span>{temPaciente ? "Alterar paciente" : "Agendar paciente"}</span>
                          <span>→</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 pt-1 text-[11px] font-medium text-slate-400">
                          <span>Use &quot;Agendar Paciente&quot; para marcar</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* MODAL AGENDAR PACIENTE (Exclusivo da aba Agendar Paciente) */}
      {ehModoAgendar && slotModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Agendar Paciente"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSlotModal(null);
          }}
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-emerald-600 px-6 py-4 text-white">
              <div>
                <h2 className="text-lg font-bold leading-tight">Agendar Paciente</h2>
                <p className="text-xs text-emerald-100">
                  {formatarDataBR(slotModal.data)} às {slotModal.horario}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => setSlotModal(null)}
                className="rounded-lg p-1 text-xl leading-none text-emerald-100 hover:text-white"
              >
                ×
              </button>
            </div>

            <div className="space-y-5 p-6">
              {/* Unidade e Especialidade BLOQUEADAS com ícone de cadeado */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="modalPatientUnit"
                    className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-500"
                  >
                    <IconeCadeado /> Unidade (Bloqueada)
                  </label>
                  <input
                    id="modalPatientUnit"
                    type="text"
                    value={unidadeAtiva?.nome ?? ""}
                    disabled
                    readOnly
                    className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-semibold text-slate-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="modalPatientSpecialty"
                    className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-500"
                  >
                    <IconeCadeado /> Especialidade (Bloqueada)
                  </label>
                  <input
                    id="modalPatientSpecialty"
                    type="text"
                    value={especialidade}
                    disabled
                    readOnly
                    className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-semibold text-slate-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
                <span className="font-medium text-slate-500">Atendimento:</span>
                <span className="font-semibold text-sky-700">
                  {slotModal.medicoNome
                    ? `${slotModal.medicoNome}${slotModal.medicoCrm ? ` (${slotModal.medicoCrm})` : ""}`
                    : "Atendimento Livre (Sem médico)"}
                </span>
              </div>

              <div>
                <label
                  htmlFor="patientSearchInput"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Buscar Paciente por Nome ou CPF *
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-3 text-slate-400">
                    <IconeBusca />
                  </span>
                  <input
                    id="patientSearchInput"
                    type="text"
                    value={buscaPaciente}
                    onChange={(e) => setBuscaPaciente(e.target.value)}
                    placeholder="Ex: Maria, João ou 111.222.333-44"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="mt-2 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-inner">
                  {pacientesFiltrados.length === 0 ? (
                    <div className="p-3 text-center text-xs text-slate-500">
                      Nenhum paciente encontrado.
                    </div>
                  ) : (
                    pacientesFiltrados.map((pac) => {
                      const selecionado = pac.id === pacienteSelecionadoId;
                      return (
                        <button
                          key={pac.id}
                          type="button"
                          onClick={() => setPacienteSelecionadoId(pac.id)}
                          className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors ${
                            selecionado
                              ? "border-l-4 border-emerald-600 bg-emerald-50"
                              : "hover:bg-slate-50"
                          }`}
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-800">{pac.nome}</p>
                            <p className="text-xs text-slate-500">
                              CPF: {formatarCpf(pac.cpf)} • Tel: {pac.telefone || "—"}
                            </p>
                          </div>
                          {selecionado ? (
                            <span className="text-emerald-600">
                              <IconeCheck />
                            </span>
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-3">
                {slotModal.pacienteId ? (
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => void aoAprovarAgendamento(null)}
                    className="mr-auto rounded-xl px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    Desmarcar paciente
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setSlotModal(null)}
                  className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => void aoAprovarAgendamento(pacienteSelecionadoId)}
                  className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-50"
                >
                  <span>Aprovar Agendamento</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* TOOLTIP FLUTUANTE DO MÉDICO */}
      {tooltip ? (
        <div
          role="tooltip"
          style={{ left: tooltip.x, top: tooltip.y }}
          className="pointer-events-none fixed z-50 w-64 rounded-xl border border-slate-700 bg-slate-900 p-3.5 text-white shadow-2xl"
        >
          <div className="mb-2 flex items-center gap-2.5 border-b border-slate-700 pb-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
              <IconeEstetoscopio />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-white">{tooltip.nome}</p>
              <p className="text-[11px] text-sky-300">{tooltip.crm}</p>
            </div>
          </div>
          <div className="space-y-1 text-xs text-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-400">Horário:</span>
              <span className="font-semibold text-white">{tooltip.horario}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Especialidade:</span>
              <span className="font-semibold text-emerald-400">{tooltip.especialidade}</span>
            </div>
          </div>
        </div>
      ) : null}

      {/* TOASTS */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2.5"
      >
        {toasts.map((t) => {
          const cor =
            t.tipo === "error"
              ? "bg-rose-600 text-white"
              : t.tipo === "info"
                ? "bg-slate-800 text-white"
                : "bg-emerald-600 text-white";
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium shadow-xl ${cor}`}
            >
              <span>{t.mensagem}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function IconeCalendario() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}

function IconeRelogio() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function IconeCadeado() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function IconeInfo() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4M12 8h.01" />
    </svg>
  );
}

function IconeBusca() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function IconeCheck() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.5 2.5 4.5-5" />
    </svg>
  );
}

function IconeMedico() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="7" r="4" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  );
}

function IconeUsuario() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5.5 19.5a6.5 6.5 0 0 1 13 0" />
    </svg>
  );
}

function IconeEstetoscopio() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M6 3v6a4 4 0 0 0 8 0V3M10 13v2a5 5 0 0 0 10 0v-2" />
      <circle cx="20" cy="11" r="2" />
    </svg>
  );
}

function IconePaciente() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 17v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5M3 14h18M7 10V7a2 2 0 0 1 2-2h2" />
    </svg>
  );
}
