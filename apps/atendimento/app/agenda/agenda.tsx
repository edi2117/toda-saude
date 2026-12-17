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

const Grade = dynamic(() => import("./grade"), {
  ssr: false,
  loading: () => <p>Carregando a agenda…</p>,
});

const SESSAO_INCERTA = "Não foi possível confirmar a sessão. Tente novamente.";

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
  const profissional = profissionais.itens?.find(({ id }) => id === profissionalId);

  function escolherEspecialidade(nova: string) {
    setEspecialidade(nova);
    if (nova && profissional?.especialidade !== nova) setProfissionalId("");
  }

  function escolherDaConsulta({ profissional: escolhido }: Agendamento) {
    setProfissionalId(escolhido.id);
    if (especialidade && especialidade !== escolhido.especialidade) {
      setEspecialidade(escolhido.especialidade);
    }
  }

  return (
    <div className="colunas">
      <div className="coluna">
        <CartaoPaciente
          token={token}
          paciente={paciente}
          aoTrocar={aoTrocar}
          aoEscolherConsulta={escolherDaConsulta}
          tratarFalha={tratarFalha}
        />
        <Filtros
          profissionais={profissionais}
          especialidade={especialidade}
          profissionalId={profissionalId}
          aoEscolherEspecialidade={escolherEspecialidade}
          aoEscolherProfissional={setProfissionalId}
        />
      </div>
      {profissional ? (
        <Grade
          key={profissional.id}
          token={token}
          profissional={profissional}
          tratarFalha={tratarFalha}
        />
      ) : (
        <p className="cartao">Escolha um profissional para ver a agenda.</p>
      )}
    </div>
  );
}

function CartaoPaciente({
  token,
  paciente,
  aoTrocar,
  aoEscolherConsulta,
  tratarFalha,
}: {
  token: string;
  paciente: PacienteAgenda;
  aoTrocar: () => void;
  aoEscolherConsulta: (consulta: Agendamento) => void;
  tratarFalha: TratarFalha;
}) {
  const consultas = useLista(
    () => listarConsultasDoPaciente(urlDaApi(), token, paciente.id),
    tratarFalha,
  );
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
              <button type="button" onClick={() => aoEscolherConsulta(consulta)}>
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
  aoEscolherEspecialidade,
  aoEscolherProfissional,
}: {
  profissionais: Lista<ProfissionalAgenda>;
  especialidade: string;
  profissionalId: string;
  aoEscolherEspecialidade: (especialidade: string) => void;
  aoEscolherProfissional: (id: string) => void;
}) {
  const itens = profissionais.itens ?? [];
  const especialidades = [...new Set(itens.map((item) => item.especialidade))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  const carregando = profissionais.itens === null;

  return (
    <section className="cartao" aria-label="Filtros">
      <FalhaDaLista lista={profissionais} />
      <div className="campo">
        <label htmlFor="especialidade">Especialidade</label>
        <select
          id="especialidade"
          disabled={carregando}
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
          disabled={carregando}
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
