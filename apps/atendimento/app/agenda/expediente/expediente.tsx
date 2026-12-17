"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  criarBloqueio,
  listarProfissionaisDaUnidade,
  obterExpediente,
  removerBloqueio,
  salvarExpediente,
  type Bloqueio,
  type Configuracao,
  type Intervalo,
  type ProfissionalAgenda,
} from "@todasaude/api-client";
import { esquecerToken, lerToken, sair, sessaoAcabou, urlDaApi } from "../../sessao";
import type { TratarFalha } from "../agenda";
import { formatarMomento } from "../eventos";

const SESSAO_INCERTA = "Não foi possível confirmar a sessão. Tente novamente.";
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const HORAS = Array.from(
  { length: 48 },
  (_, meia) => `${String(Math.floor(meia / 2)).padStart(2, "0")}:${meia % 2 ? "30" : "00"}`,
);

/** Uma gravação por vez na tela: enquanto há uma, os outros botões e o profissional esperam. */
type Gravacao = "expediente" | "bloqueio" | "remocao" | null;

type Secao = {
  token: string;
  profissionalId: string;
  gravacao: Gravacao;
  aoGravar: (gravacao: Gravacao) => void;
  tratarFalha: TratarFalha;
};

export function Expediente() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    const guardado = lerToken();
    if (guardado) setToken(guardado);
    else router.replace("/entrar");
  }, [router]);

  return token ? <ExpedienteComSessao token={token} /> : null;
}

function ExpedienteComSessao({ token }: { token: string }) {
  const router = useRouter();
  const [negado, setNegado] = useState("");
  const [saindo, setSaindo] = useState(false);
  const [profissionalId, setProfissionalId] = useState("");
  const [gravacao, setGravacao] = useState<Gravacao>(null);
  const profissionais = useConsulta<ProfissionalAgenda[]>(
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
        <h1>Expediente e bloqueios</h1>
        <Link href="/agenda">Voltar para a agenda</Link>
        {botaoSair}
      </header>
      <div className="colunas">
        <section className="cartao" aria-label="Profissional">
          <FalhaDaConsulta consulta={profissionais} />
          <div className="campo">
            <label htmlFor="profissional">Profissional</label>
            <select
              id="profissional"
              disabled={!profissionais.dados || gravacao !== null}
              value={profissionalId}
              onChange={(evento) => setProfissionalId(evento.target.value)}
            >
              <option value="">Escolha…</option>
              {profissionais.dados
                ?.filter(({ agendavel }) => agendavel)
                .map(({ id, nome, especialidade }) => (
                  <option key={id} value={id}>
                    {nome}, {especialidade}
                  </option>
                ))}
            </select>
          </div>
        </section>
        {profissionalId ? (
          <ConfiguracaoDoProfissional
            key={profissionalId}
            token={token}
            profissionalId={profissionalId}
            gravacao={gravacao}
            aoGravar={setGravacao}
            tratarFalha={tratarFalha}
          />
        ) : (
          <p className="cartao">Escolha um profissional para ver o expediente.</p>
        )}
      </div>
    </main>
  );
}

function ConfiguracaoDoProfissional(secao: Secao) {
  const configuracao = useConsulta<Configuracao>(
    () => obterExpediente(urlDaApi(), secao.token, secao.profissionalId),
    secao.tratarFalha,
  );

  if (!configuracao.dados) {
    return (
      <section className="cartao" aria-label="Expediente">
        <FalhaDaConsulta consulta={configuracao} />
        {configuracao.erro ? null : <p>Carregando…</p>}
      </section>
    );
  }
  return (
    <div className="coluna">
      <Semana {...secao} gravados={configuracao.dados.intervalos} />
      <Bloqueios {...secao} gravados={configuracao.dados.bloqueios} />
    </div>
  );
}

type Linha = Intervalo & { chave: string };

function emLinhas(intervalos: Intervalo[]): Linha[] {
  return intervalos.map((intervalo) => ({ ...intervalo, chave: novaChave() }));
}

let chaves = 0;

function novaChave() {
  return `intervalo-${++chaves}`;
}

function Semana({
  token,
  profissionalId,
  gravacao,
  aoGravar,
  tratarFalha,
  gravados,
}: Secao & { gravados: Intervalo[] }) {
  const [linhas, setLinhas] = useState(() => emLinhas(gravados));
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  function mudar(novas: Linha[]) {
    setLinhas(novas);
    setAviso("");
  }

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    setAviso("");
    aoGravar("expediente");
    const intervalos = linhas.map(({ diaSemana, inicio, fim }) => ({ diaSemana, inicio, fim }));
    const resposta = await salvarExpediente(urlDaApi(), token, profissionalId, intervalos);
    if (resposta.ok) {
      setLinhas(emLinhas(resposta.corpo.intervalos));
      setAviso("Expediente salvo.");
    } else {
      const mensagem = await tratarFalha(resposta);
      if (!mensagem) return;
      setErro(mensagem);
    }
    aoGravar(null);
  }

  return (
    <section className="cartao" aria-labelledby="titulo-expediente">
      <h2 id="titulo-expediente">Expediente da semana</h2>
      <form onSubmit={aoEnviar}>
        {DIAS.map((nome, diaSemana) => (
          <Dia
            key={nome}
            nome={nome}
            travado={gravacao === "expediente"}
            linhas={linhas.filter((linha) => linha.diaSemana === diaSemana)}
            aoAdicionar={(intervalo) =>
              mudar([...linhas, { ...intervalo, diaSemana, chave: novaChave() }])
            }
            aoMudar={(chave, parte) =>
              mudar(linhas.map((linha) => (linha.chave === chave ? { ...linha, ...parte } : linha)))
            }
            aoRemover={(chave) => mudar(linhas.filter((linha) => linha.chave !== chave))}
          />
        ))}
        <div className="formulario">
          {erro ? (
            <p className="erro" role="alert">
              {erro}
            </p>
          ) : null}
          <p className="situacao" aria-live="polite">
            {aviso}
          </p>
          <button className="btn primario" type="submit" disabled={gravacao !== null}>
            {gravacao === "expediente" ? "Salvando…" : "Salvar expediente"}
          </button>
        </div>
      </form>
    </section>
  );
}

type Horas = { inicio: string; fim: string };

function Dia({
  nome,
  travado,
  linhas,
  aoAdicionar,
  aoMudar,
  aoRemover,
}: {
  nome: string;
  travado: boolean;
  linhas: Linha[];
  aoAdicionar: (intervalo: Horas) => void;
  aoMudar: (chave: string, parte: Partial<Horas>) => void;
  aoRemover: (chave: string) => void;
}) {
  const adicionar = useRef<HTMLButtonElement>(null);

  return (
    <fieldset className="dia" disabled={travado}>
      <legend>{nome}</legend>
      {linhas.length === 0 ? <p className="dica">Sem expediente.</p> : null}
      {linhas.map(({ chave, inicio, fim }, posicao) => (
        <div
          key={chave}
          className="linha"
          role="group"
          aria-label={`${nome}, intervalo ${posicao + 1}`}
        >
          <CampoHora
            id={`${chave}-inicio`}
            rotulo="Início"
            valor={inicio}
            aoMudar={(hora) => aoMudar(chave, { inicio: hora })}
          />
          <CampoHora
            id={`${chave}-fim`}
            rotulo="Fim"
            valor={fim}
            aoMudar={(hora) => aoMudar(chave, { fim: hora })}
          />
          <button
            className="btn"
            type="button"
            onClick={() => {
              aoRemover(chave);
              adicionar.current?.focus();
            }}
          >
            Remover
          </button>
        </div>
      ))}
      <div className="acoes">
        <button
          ref={adicionar}
          className="btn"
          type="button"
          onClick={() => aoAdicionar(proximoIntervalo(linhas))}
        >
          Adicionar intervalo
        </button>
      </div>
    </fieldset>
  );
}

// Sugere 08:00–12:00 e, depois do último intervalo do dia, uma hora de pausa e mais um turno.
function proximoIntervalo(linhas: Horas[]): Horas {
  if (linhas.length === 0) return { inicio: "08:00", fim: "12:00" };
  const ultimoFim = Math.max(...linhas.map(({ fim }) => HORAS.indexOf(fim)));
  const inicio = Math.min(ultimoFim + 2, HORAS.length - 2);
  return { inicio: HORAS[inicio], fim: HORAS[Math.min(inicio + 8, HORAS.length - 1)] };
}

function CampoHora({
  id,
  rotulo,
  valor,
  aoMudar,
}: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (hora: string) => void;
}) {
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <select id={id} required value={valor} onChange={(evento) => aoMudar(evento.target.value)}>
        {valor ? null : <option value="">Escolha…</option>}
        {HORAS.map((hora) => (
          <option key={hora}>{hora}</option>
        ))}
      </select>
    </div>
  );
}

const FORMULARIO_VAZIO = { diaInicio: "", horaInicio: "", diaFim: "", horaFim: "", motivo: "" };

function Bloqueios({
  token,
  profissionalId,
  gravacao,
  aoGravar,
  tratarFalha,
  gravados,
}: Secao & { gravados: Bloqueio[] }) {
  const [bloqueios, setBloqueios] = useState(gravados);
  const [formulario, setFormulario] = useState(FORMULARIO_VAZIO);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [erroAoCriar, setErroAoCriar] = useState("");
  const [erroAoRemover, setErroAoRemover] = useState("");
  const [aviso, setAviso] = useState("");
  const titulo = useRef<HTMLHeadingElement>(null);

  function limparMensagens() {
    setErroAoCriar("");
    setErroAoRemover("");
    setAviso("");
  }

  function preencher(parte: Partial<typeof FORMULARIO_VAZIO>) {
    setFormulario((atual) => ({ ...atual, ...parte }));
    setAviso("");
  }

  // Sem resposta, a gravação pode ter acontecido: a lista do servidor é que diz.
  async function reler() {
    const resposta = await obterExpediente(urlDaApi(), token, profissionalId);
    if (resposta.ok) setBloqueios(resposta.corpo.bloqueios);
  }

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    limparMensagens();
    aoGravar("bloqueio");
    const resposta = await criarBloqueio(urlDaApi(), token, profissionalId, {
      inicio: `${formulario.diaInicio}T${formulario.horaInicio}`,
      fim: `${formulario.diaFim}T${formulario.horaFim}`,
      motivo: formulario.motivo,
    });
    if (resposta.ok) {
      setBloqueios((atuais) =>
        [...atuais, resposta.corpo].sort((a, b) => a.inicio.localeCompare(b.inicio)),
      );
      setFormulario(FORMULARIO_VAZIO);
      setAviso("Bloqueio criado.");
    } else {
      const mensagem = await tratarFalha(resposta);
      if (!mensagem) return;
      if (resposta.status === 0) await reler();
      setErroAoCriar(
        resposta.status === 0
          ? "Não foi possível confirmar. Confira os bloqueios antes de tentar de novo."
          : mensagem,
      );
    }
    aoGravar(null);
  }

  async function remover(id: string) {
    limparMensagens();
    aoGravar("remocao");
    const resposta = await removerBloqueio(urlDaApi(), token, id);
    if (resposta.ok) {
      setBloqueios((atuais) => atuais.filter((bloqueio) => bloqueio.id !== id));
      setAviso("Bloqueio removido.");
    } else {
      const mensagem = await tratarFalha(resposta);
      if (!mensagem) return;
      if (resposta.status === 0 || resposta.status === 404) await reler();
      setErroAoRemover(mensagem);
    }
    setConfirmando(null);
    aoGravar(null);
    titulo.current?.focus();
  }

  return (
    <section className="cartao" aria-labelledby="titulo-bloqueios">
      <h2 id="titulo-bloqueios" ref={titulo} tabIndex={-1}>
        Bloqueios
      </h2>
      <p className="situacao" aria-live="polite">
        {aviso}
      </p>
      {erroAoRemover ? (
        <p className="erro" role="alert">
          {erroAoRemover}
        </p>
      ) : null}
      {bloqueios.length === 0 ? <p>Nenhum bloqueio vigente ou futuro.</p> : null}
      {bloqueios.map(({ id, inicio, fim, motivo }) => {
        const periodo = `${formatarMomento(inicio)} até ${formatarMomento(fim)}`;
        return (
          <div key={id} className="linha" role="group" aria-label={`Bloqueio de ${periodo}`}>
            <p style={{ flex: "1 1 260px", minWidth: 0, overflowWrap: "anywhere" }}>
              {periodo}
              {motivo ? (
                <>
                  <br />
                  {motivo}
                </>
              ) : null}
            </p>
            {id && confirmando === id ? (
              // "Voltar" ocupa o lugar do "Remover": um clique duplo desiste em vez de apagar
              <div key="confirmar" className="acoes">
                <button
                  className="btn perigo"
                  type="button"
                  autoFocus
                  disabled={gravacao !== null}
                  onClick={() => void remover(id)}
                >
                  {gravacao === "remocao" ? "Removendo…" : "Confirmar remoção"}
                </button>
                <button
                  className="btn"
                  type="button"
                  style={{ minWidth: 112 }}
                  disabled={gravacao !== null}
                  onClick={() => {
                    setConfirmando(null);
                    titulo.current?.focus();
                  }}
                >
                  Voltar
                </button>
              </div>
            ) : (
              <button
                key="remover"
                className="btn"
                type="button"
                disabled={gravacao !== null}
                onClick={() => {
                  limparMensagens();
                  setConfirmando(id);
                }}
              >
                Remover
              </button>
            )}
          </div>
        );
      })}

      <h3>Novo bloqueio</h3>
      <form autoComplete="off" onSubmit={aoEnviar}>
        <MomentoDoBloqueio
          id="bloqueio-inicio"
          rotulo="Início"
          travado={gravacao === "bloqueio"}
          dia={formulario.diaInicio}
          hora={formulario.horaInicio}
          aoMudarDia={(diaInicio) => preencher({ diaInicio })}
          aoMudarHora={(horaInicio) => preencher({ horaInicio })}
        />
        <MomentoDoBloqueio
          id="bloqueio-fim"
          rotulo="Fim"
          travado={gravacao === "bloqueio"}
          dia={formulario.diaFim}
          hora={formulario.horaFim}
          aoMudarDia={(diaFim) => preencher({ diaFim })}
          aoMudarHora={(horaFim) => preencher({ horaFim })}
        />
        <div className="formulario">
          <div className="campo">
            <label htmlFor="bloqueio-motivo">Motivo (opcional)</label>
            <input
              id="bloqueio-motivo"
              autoComplete="off"
              maxLength={200}
              aria-describedby="dica-motivo"
              readOnly={gravacao === "bloqueio"}
              value={formulario.motivo}
              onChange={(evento) => preencher({ motivo: evento.target.value })}
            />
            <p className="dica" id="dica-motivo">
              Ex.: férias, reunião. Não escreva motivo de saúde.
            </p>
          </div>
          {erroAoCriar ? (
            <p className="erro" role="alert">
              {erroAoCriar}
            </p>
          ) : null}
          <button className="btn primario" type="submit" disabled={gravacao !== null}>
            {gravacao === "bloqueio" ? "Salvando…" : "Criar bloqueio"}
          </button>
        </div>
      </form>
    </section>
  );
}

function MomentoDoBloqueio({
  id,
  rotulo,
  travado,
  dia,
  hora,
  aoMudarDia,
  aoMudarHora,
}: {
  id: string;
  rotulo: string;
  travado: boolean;
  dia: string;
  hora: string;
  aoMudarDia: (dia: string) => void;
  aoMudarHora: (hora: string) => void;
}) {
  return (
    <fieldset className="dia" disabled={travado}>
      <legend>{rotulo}</legend>
      <div className="linha">
        <div className="campo">
          <label htmlFor={`${id}-dia`}>Data</label>
          <input
            id={`${id}-dia`}
            type="date"
            max="9999-12-31"
            required
            value={dia}
            onChange={(evento) => aoMudarDia(evento.target.value)}
          />
        </div>
        <CampoHora id={`${id}-hora`} rotulo="Hora" valor={hora} aoMudar={aoMudarHora} />
      </div>
    </fieldset>
  );
}

type Consulta<T> = { dados: T | null; erro: string; recarregar: () => void };

function FalhaDaConsulta({ consulta }: { consulta: Consulta<unknown> }) {
  if (!consulta.erro) return null;
  return (
    <>
      <p className="erro" role="alert">
        {consulta.erro}
      </p>
      <button className="btn" type="button" onClick={consulta.recarregar}>
        Tentar novamente
      </button>
    </>
  );
}

function useConsulta<T>(
  pedir: () => Promise<{ ok: true; corpo: T } | { ok: false; status: number; mensagem: string }>,
  tratarFalha: TratarFalha,
): Consulta<T> {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState("");
  const consulta = useRef(0);

  async function carregar() {
    const minha = ++consulta.current;
    setErro("");
    const resposta = await pedir();
    if (minha !== consulta.current) return;
    if (resposta.ok) {
      setDados(resposta.corpo);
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

  return { dados, erro, recarregar: () => void carregar() };
}
