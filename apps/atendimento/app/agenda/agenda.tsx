"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  listarConsultasDoPaciente,
  listarProfissionaisDaUnidade,
  type Agendamento,
  type PacienteAgenda,
  type ProfissionalAgenda,
} from "@todasaude/api-client";
import { esquecerToken, lerToken, sair, sessaoAcabou, urlDaApi } from "../sessao";
import { BuscaPaciente } from "./busca-paciente";
import { formatarCpf, formatarMomento } from "./eventos";
import { ModalConfirmacao } from "./modal-confirmacao";
import { ModalDetalhes } from "./modal-detalhes";

const Grade = dynamic(() => import("./grade"), {
  ssr: false,
  loading: () => <p>Carregando a agenda…</p>,
});

const SESSAO_INCERTA = "Não foi possível confirmar a sessão. Tente novamente.";
const DIFERENCA_TOLERADA = 5 * 60 * 1000;

/** Devolve a mensagem para mostrar no lugar, ou `null` quando a tela inteira vai mudar. */
export type TratarFalha = (falha: { status: number; mensagem: string }) => Promise<string | null>;

export function Agenda() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    const guardado = lerToken();
    if (guardado) setToken(guardado);
    else router.replace("/entrar");
  }, [router]);

  return token ? <AgendaComSessao token={token} /> : null;
}

function AgendaComSessao({ token }: { token: string }) {
  const router = useRouter();
  const [negado, setNegado] = useState("");
  const [saindo, setSaindo] = useState(false);
  const [paciente, setPaciente] = useState<PacienteAgenda | null>(null);
  const [trocou, setTrocou] = useState(false);
  // pedida já na entrada: é ela que recusa a conta sem acesso antes de alguém digitar
  const profissionais = useLista(
    () => listarProfissionaisDaUnidade(urlDaApi(), token),
    tratarFalha,
  );

  async function tratarFalha({ status, mensagem }: Parameters<TratarFalha>[0]) {
    if (status === 403) {
      setNegado(mensagem);
      return null;
    }
    if (status !== 401) return mensagem;
    if (!(await sessaoAcabou(token))) return SESSAO_INCERTA;
    esquecerToken();
    router.replace("/entrar");
    return null;
  }

  async function encerrar() {
    setSaindo(true);
    await sair(token);
    router.replace("/entrar");
  }

  function fixar(escolhido: PacienteAgenda) {
    setPaciente(escolhido);
    profissionais.recarregar();
  }

  const botaoSair = (
    <button className="btn" type="button" disabled={saindo} onClick={() => void encerrar()}>
      Sair
    </button>
  );

  if (negado) {
    return (
      <main className="largo">
        <p className="erro" role="alert">
          {negado}
        </p>
        <div className="acoes">{botaoSair}</div>
      </main>
    );
  }

  return (
    <main className="largo">
      <header className="cabecalho">
        <h1>Agenda</h1>
        <Link href="/agenda/expediente">Configurar expediente</Link>
        {botaoSair}
      </header>
      {paciente ? (
        <AgendaDoPaciente
          key={paciente.id}
          token={token}
          paciente={paciente}
          profissionais={profissionais}
          aoTrocar={() => {
            setTrocou(true);
            setPaciente(null);
          }}
          tratarFalha={tratarFalha}
        />
      ) : (
        <div className="colunas">
          <BuscaPaciente token={token} focar={trocou} aoFixar={fixar} tratarFalha={tratarFalha} />
        </div>
      )}
    </main>
  );
}

function AgendaDoPaciente({
  token,
  paciente,
  profissionais,
  aoTrocar,
  tratarFalha,
}: {
  token: string;
  paciente: PacienteAgenda;
  profissionais: Lista<ProfissionalAgenda>;
  aoTrocar: () => void;
  tratarFalha: TratarFalha;
}) {
  const [especialidade, setEspecialidade] = useState("");
  const [profissionalId, setProfissionalId] = useState("");
  const [aberto, setAberto] = useState<ModalAberto | null>(null);
  const [reagendando, setReagendando] = useState<Agendamento | null>(null);
  const [aviso, setAviso] = useState("");
  const [recarga, setRecarga] = useState(0);
  const relogio = useRelogio();
  const origem = useRef<string | null>(null);
  const consultas = useLista(
    () => listarConsultasDoPaciente(urlDaApi(), token, paciente.id),
    tratarFalha,
  );
  const profissional = profissionais.itens?.find(({ id }) => id === profissionalId);

  useEffect(devolverFoco, [aberto, consultas.itens]);

  // entrar e sair do reagendamento tira de cena o que estava focado
  useEffect(() => {
    if (origem.current) focarTitulo();
  }, [reagendando]);

  // O modal já devolve o foco ao fechar; aqui entra o caso de a origem ter sido redesenhada ou sumido.
  function devolverFoco() {
    if (!origem.current || document.querySelector("dialog[open]")) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    const elemento = document.querySelector<HTMLElement>(
      `[data-origem="${CSS.escape(origem.current)}"]`,
    );
    const focavel = elemento?.matches("button, [tabindex]")
      ? elemento
      : elemento?.querySelector<HTMLElement>("[tabindex]");
    if (focavel) focavel.focus();
    else focarTitulo();
  }

  function escolherEspecialidade(nova: string) {
    setEspecialidade(nova);
    if (nova && profissional?.especialidade !== nova) setProfissionalId("");
  }

  function abrir(modal: ModalAberto, idDaOrigem: string) {
    origem.current = idDaOrigem;
    setAviso("");
    setAberto(modal);
  }

  function abrirDoCartao(consulta: Agendamento) {
    const escolhido = consulta.profissional;
    setProfissionalId(escolhido.id);
    if (especialidade && especialidade !== escolhido.especialidade) {
      setEspecialidade(escolhido.especialidade);
    }
    if (!profissionais.itens?.some(({ id }) => id === escolhido.id)) profissionais.recarregar();
    abrir({ tipo: "detalhes", consulta }, origemNoCartao(consulta));
  }

  function recarregar() {
    setRecarga((atual) => atual + 1);
    consultas.recarregar();
  }

  function concluir(mensagem: string) {
    setAberto(null);
    setReagendando(null);
    setAviso(mensagem);
    recarregar();
    // quem não atende mais sai da lista quando a última consulta é cancelada
    if (!profissional?.agendavel) profissionais.recarregar();
  }

  return (
    <div className="colunas">
      <div className="coluna">
        <CartaoPaciente
          paciente={paciente}
          consultas={consultas}
          travado={reagendando !== null}
          aoTrocar={aoTrocar}
          aoEscolherConsulta={abrirDoCartao}
        />
        <Filtros
          profissionais={profissionais}
          especialidade={especialidade}
          profissionalId={profissionalId}
          travado={reagendando !== null}
          aoEscolherEspecialidade={escolherEspecialidade}
          aoEscolherProfissional={setProfissionalId}
        />
      </div>
      <div className="coluna">
        <div className="avisos" aria-live="polite">
          {aviso ? <p className="situacao">{aviso}</p> : null}
          {reagendando ? (
            <div className="faixa">
              <p>
                Reagendando a consulta de {reagendando.paciente.nome},{" "}
                {formatarMomento(reagendando.inicio)}. Escolha um horário livre.
              </p>
              <button className="btn" type="button" onClick={() => setReagendando(null)}>
                Desistir
              </button>
            </div>
          ) : null}
        </div>
        {profissional ? (
          <Grade
            key={profissional.id}
            token={token}
            profissional={profissional}
            relogio={relogio}
            recarga={recarga}
            tratarFalha={tratarFalha}
            aoAtualizar={devolverFoco}
            aoAcionarLivre={(inicio) => abrir({ tipo: "confirmacao", inicio }, `livre-${inicio}`)}
            aoAcionarOcupado={
              reagendando
                ? undefined
                : (consulta) => abrir({ tipo: "detalhes", consulta }, consulta.id)
            }
          />
        ) : (
          <p className="cartao">Escolha um profissional para ver a agenda.</p>
        )}
      </div>
      {aberto?.tipo === "confirmacao" && profissional ? (
        <ModalConfirmacao
          token={token}
          paciente={paciente}
          profissional={profissional}
          inicio={aberto.inicio}
          reagendando={reagendando}
          aoGravar={() => concluir(reagendando ? "Consulta reagendada." : "Consulta marcada.")}
          aoRecarregar={recarregar}
          aoFechar={() => setAberto(null)}
          tratarFalha={tratarFalha}
        />
      ) : null}
      {aberto?.tipo === "detalhes" ? (
        <ModalDetalhes
          token={token}
          consulta={aberto.consulta}
          futura={aberto.consulta.inicio > relogio.agora().toISOString().slice(0, 16)}
          agendavel={profissional?.agendavel ?? false}
          aoReagendar={() => {
            setReagendando(aberto.consulta);
            setAberto(null);
          }}
          aoCancelar={() => concluir("Consulta cancelada.")}
          aoRecarregar={recarregar}
          aoFechar={() => setAberto(null)}
          tratarFalha={tratarFalha}
        />
      ) : null}
    </div>
  );
}

type ModalAberto =
  | { tipo: "confirmacao"; inicio: string }
  | { tipo: "detalhes"; consulta: Agendamento };

function origemNoCartao(consulta: Agendamento): string {
  return `cartao-${consulta.id}`;
}

function focarTitulo() {
  const titulo =
    document.getElementById("titulo-grade") ?? document.getElementById("titulo-paciente");
  titulo?.focus();
}

function CartaoPaciente({
  paciente,
  consultas,
  travado,
  aoTrocar,
  aoEscolherConsulta,
}: {
  paciente: PacienteAgenda;
  consultas: Lista<Agendamento>;
  travado: boolean;
  aoTrocar: () => void;
  aoEscolherConsulta: (consulta: Agendamento) => void;
}) {
  const titulo = useRef<HTMLHeadingElement>(null);

  // o botão que fixou o paciente saiu da tela junto com a busca
  useEffect(() => titulo.current?.focus(), []);

  return (
    <section className="cartao" aria-labelledby="titulo-paciente">
      <h2 id="titulo-paciente" ref={titulo} tabIndex={-1}>
        {paciente.nome}
      </h2>
      <p>CPF {formatarCpf(paciente.cpf)}</p>
      <button className="btn" type="button" onClick={aoTrocar}>
        Trocar Paciente
      </button>
      <h3>Próximas consultas</h3>
      <FalhaDaLista lista={consultas} />
      {consultas.itens === null && !consultas.erro ? <p>Carregando…</p> : null}
      {consultas.itens?.length === 0 ? <p>Nenhuma consulta marcada.</p> : null}
      {consultas.itens && consultas.itens.length > 0 ? (
        <ul className="lista-botoes">
          {consultas.itens.map((consulta) => (
            <li key={consulta.id}>
              <button
                type="button"
                data-origem={origemNoCartao(consulta)}
                disabled={travado}
                onClick={() => aoEscolherConsulta(consulta)}
              >
                {formatarMomento(consulta.inicio)}
                <small>
                  {consulta.profissional.nome}, {consulta.profissional.especialidade}
                </small>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function Filtros({
  profissionais,
  especialidade,
  profissionalId,
  travado,
  aoEscolherEspecialidade,
  aoEscolherProfissional,
}: {
  profissionais: Lista<ProfissionalAgenda>;
  especialidade: string;
  profissionalId: string;
  travado: boolean;
  aoEscolherEspecialidade: (especialidade: string) => void;
  aoEscolherProfissional: (id: string) => void;
}) {
  const itens = profissionais.itens ?? [];
  const especialidades = [...new Set(itens.map((item) => item.especialidade))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  const desabilitado = travado || profissionais.itens === null;

  return (
    <section className="cartao" aria-label="Filtros">
      <FalhaDaLista lista={profissionais} />
      <div className="campo">
        <label htmlFor="especialidade">Especialidade</label>
        <select
          id="especialidade"
          disabled={desabilitado}
          value={especialidade}
          onChange={(evento) => aoEscolherEspecialidade(evento.target.value)}
        >
          <option value="">Todas</option>
          {especialidades.map((nome) => (
            <option key={nome}>{nome}</option>
          ))}
        </select>
      </div>
      <div className="campo">
        <label htmlFor="profissional">Profissional</label>
        <select
          id="profissional"
          disabled={desabilitado}
          value={profissionalId}
          onChange={(evento) => aoEscolherProfissional(evento.target.value)}
        >
          <option value="">Escolha…</option>
          {itens
            .filter((item) => !especialidade || item.especialidade === especialidade)
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.agendavel ? item.nome : `${item.nome} (não atende mais aqui)`}
              </option>
            ))}
        </select>
      </div>
    </section>
  );
}

function FalhaDaLista({ lista }: { lista: Lista<unknown> }) {
  if (!lista.erro) return null;
  return (
    <>
      <p className="erro" role="alert">
        {lista.erro}
      </p>
      <button className="btn" type="button" onClick={lista.recarregar}>
        Tentar novamente
      </button>
    </>
  );
}

type Lista<T> = { itens: T[] | null; erro: string; recarregar: () => void };

function useLista<T>(
  pedir: () => Promise<{ ok: true; corpo: T[] } | { ok: false; status: number; mensagem: string }>,
  tratarFalha: TratarFalha,
): Lista<T> {
  const [itens, setItens] = useState<T[] | null>(null);
  const [erro, setErro] = useState("");
  const consulta = useRef(0);

  async function carregar() {
    const minha = ++consulta.current;
    setErro("");
    const resposta = await pedir();
    if (minha !== consulta.current) return;
    if (resposta.ok) {
      setItens(resposta.corpo);
      return;
    }
    const mensagem = await tratarFalha(resposta);
    if (mensagem && minha === consulta.current) setErro(mensagem);
  }

  useEffect(() => {
    void carregar();
    return () => {
      consulta.current += 1;
    };
  }, []);

  return { itens, erro, recarregar: () => void carregar() };
}

export type Relogio = { agora: () => Date; acertar: (agora: string) => void; versao: number };

/** `versao` muda quando a hora da API corrige a do computador além da tolerância. */
function useRelogio(): Relogio {
  const [relogio] = useState(criarRelogio);
  const [versao, setVersao] = useState(0);
  return {
    agora: relogio.agora,
    acertar(agora) {
      if (relogio.acertar(agora)) setVersao((atual) => atual + 1);
    },
    versao,
  };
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
