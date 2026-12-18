"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { FichaPaciente } from "./ficha";

type Aba = "inicio" | "consultas" | "receitas" | "vacinas" | "eventos";

const DEMO = {
  profissional: "Dra. Camila Torres",
  unidade: "UBS Vila Nova",
  adesao: "67%",
  programa: "Promoção da saúde",
  explicacao: "Sem patologia registrada. Rastreamentos periódicos e hábitos saudáveis liberados.",
  pressao: { sistolica: 116, diastolica: 74, serie: [118, 120, 114, 116] },
  imc: { valor: "22,8 · eutrófica", serie: [22.4, 22.6, 22.9, 22.8] },
  atividades: [
    { nome: "Caminhada no parque", tempo: "40 min", data: "01/12/2026" },
    { nome: "Horta comunitária", tempo: "25 min", data: "28/11/2026" },
  ],
  qualidadeVida: "8,6 / 10",
  controle: {
    pressao: "Sem hipertensão",
    alergia: "Dipirona",
    cronicas: "Nenhuma registrada",
    familiar: "Mãe com hipertensão leve",
  },
  consultas: [
    { titulo: "Saúde da mulher", local: "UBS Vila Nova · Dra. Camila Torres", quando: "10/12/2026 · 10:15", status: "Confirmada", tom: "ok" },
    { titulo: "Avaliação nutricional", local: "UBS Vila Nova · Dra. Camila Torres", quando: "22/01/2027 · 16:00", status: "Pendente", tom: "wait" },
  ],
  receitas: [
    { titulo: "Plano de nutrição preventiva", texto: "Orientação alimentar registrada pela equipe. Validade: 90 dias.", status: "Ativa", tom: "ok" },
  ],
  vacinas: [
    { titulo: "Influenza sazonal", texto: "Próxima dose prevista para 06/04/2027.", status: "Próxima", tom: "wait" },
    { titulo: "Hepatite B", texto: "Esquema de 3 doses concluído em 12/03/2026.", status: "Aplicada", tom: "ok" },
  ],
  eventos: [
    { titulo: "Caminhada com a vizinhança", texto: "Praça da Vila Nova · 20/12/2026 · 7h", status: "Seu evento", tom: "teal" },
    { titulo: "Mutirão de vacinação", texto: "UBS Vila Nova · 10/01/2027 · 8h às 16h", status: "Campanha", tom: "amber" },
  ],
} as const;

function formatarCns(cns: string | null): string {
  if (!cns) return "—";
  const digitos = cns.replace(/\D/g, "");
  if (digitos.length !== 15) return cns;
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 7)}.${digitos.slice(7, 11)}.${digitos.slice(11)}`;
}

function idadeDe(nascimento: string): number | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nascimento);
  if (!partes) return null;
  const [ano, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  const hoje = new Date();
  let idade = hoje.getFullYear() - ano;
  const mesAtual = hoje.getMonth() + 1;
  if (mesAtual < mes || (mesAtual === mes && hoje.getDate() < dia)) idade -= 1;
  return idade >= 0 ? idade : null;
}

function faseDaVida(idade: number | null): string {
  if (idade === null) return "";
  if (idade < 12) return "Criança";
  if (idade < 18) return "Adolescente";
  if (idade < 60) return "Adulta";
  return "Pessoa idosa";
}

function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "TS";
  const primeira = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? "") : "";
  return `${primeira}${ultima}`.toUpperCase();
}

function Spark({ dados, cor }: { dados: readonly number[]; cor: string }) {
  const pontos = useMemo(() => {
    if (dados.length === 0) return "";
    const minimo = Math.min(...dados);
    const maximo = Math.max(...dados);
    const faixa = Math.max(maximo - minimo, 0.01);
    return dados
      .map((valor, indice) => {
        const x = dados.length === 1 ? 60 : (indice / (dados.length - 1)) * 120;
        const y = 28 - ((valor - minimo) / faixa) * 23;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [dados]);

  return (
    <svg className="spark" viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true">
      <polyline fill="none" stroke={cor} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" points={pontos} />
    </svg>
  );
}

function Icone({ nome }: { nome: Aba }) {
  const caminho: Record<Aba, string> = {
    inicio: "M3 10.5 12 3l9 7.5M5.5 9.5V21h13V9.5M9.5 21v-6h5v6",
    consultas: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM8 12h2M14 12h2M8 16h2M14 16h2",
    receitas: "M7 3h8l4 4v14H7zM15 3v4h4M10 12h4M10 16h4",
    vacinas: "m14 4 6 6M9 9l6 6M4 20l5-5M12 6l6 6M5 15l4 4M8 12l4 4",
    eventos: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM12 11v5M9.5 13.5h5",
  };
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={caminho[nome]} />
    </svg>
  );
}

function formatarSincronizacao(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(data);
}

export function HomeView({
  ficha,
  aoSair,
  semConexao = false,
  sincronizadoEm = null,
}: {
  ficha: FichaPaciente;
  aoSair: () => void;
  semConexao?: boolean;
  sincronizadoEm?: string | null;
}) {
  const [aba, setAba] = useState<Aba>("inicio");
  const [historico, setHistorico] = useState<string>(DEMO.controle.familiar);
  const [historicoSalvo, setHistoricoSalvo] = useState("");
  const idade = idadeDe(ficha.nascimento);
  const fase = faseDaVida(idade);
  const iniciais = iniciaisDe(ficha.nome);
  const tabs: { id: Aba; rotulo: string }[] = [
    { id: "inicio", rotulo: "Início" },
    { id: "consultas", rotulo: "Consultas" },
    { id: "receitas", rotulo: "Receitas" },
    { id: "vacinas", rotulo: "Vacinas" },
    { id: "eventos", rotulo: "Eventos" },
  ];

  function salvarHistorico(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setHistoricoSalvo("Histórico salvo nesta demonstração.");
  }

  return (
    <div className="patient-shell">
      <header className="appbar">
        <div>
          <p className="who">Toda Saúde</p>
          <h1>Minha saúde</h1>
        </div>
        <button className="btn-sair" type="button" onClick={aoSair}>
          Sair
        </button>
      </header>
      <div className="profissional">
        <span>Profissional que atende</span>
        <strong>{DEMO.profissional}</strong>
      </div>
      {semConexao ? (
        <div className="offline-banner" role="status">
          <strong>Sem conexão com o servidor.</strong> Mostrando os dados salvos no dispositivo.
          {sincronizadoEm && formatarSincronizacao(sincronizadoEm) ? (
            <span> Última sincronização: {formatarSincronizacao(sincronizadoEm)}.</span>
          ) : null}
        </div>
      ) : null}
      <div className="patient-scroll">
        {aba === "inicio" ? (
          <>
            <article className="card-id">
              <div className="headrow">
                <span className="avatar" aria-hidden="true">{iniciais}</span>
                <div>
                  <span className="badge">SADIO · PROMOÇÃO</span>
                  <h2>{ficha.nome}</h2>
                  <p>{idade !== null ? `${idade} anos${fase ? ` · ${fase}` : ""}` : "Data de nascimento não informada"}</p>
                  <p>{DEMO.programa}</p>
                </div>
              </div>
              <div className="meta">
                <div><small>CNS</small><b>{formatarCns(ficha.cns)}</b></div>
                <div><small>Unidade</small><b>{DEMO.unidade}</b></div>
                <div><small>Sangue</small><b>{ficha.tipoSanguineo ?? "—"}</b></div>
                <div><small>Adesão</small><b>{DEMO.adesao}</b></div>
              </div>
            </article>
            <div className="explain">{DEMO.explicacao}</div>

            <h2 className="section-title">Última aferição</h2>
            <div className="grid2">
              <div className="vital">
                <small>Pressão</small>
                <b>{DEMO.pressao.sistolica} x {DEMO.pressao.diastolica} mmHg</b>
                <Spark dados={DEMO.pressao.serie} cor="#0f766e" />
              </div>
              <div className="vital">
                <small>IMC</small>
                <b>{DEMO.imc.valor}</b>
                <Spark dados={DEMO.imc.serie} cor="#0369a1" />
              </div>
            </div>

            <h2 className="section-title">Atividades</h2>
            {DEMO.atividades.map((atividade) => (
              <article className="item" key={atividade.nome}>
                <h3>{atividade.nome}</h3>
                <p>{atividade.tempo} · {atividade.data}</p>
              </article>
            ))}

            <div className="vital">
              <small>Qualidade de vida</small>
              <b>{DEMO.qualidadeVida}</b>
            </div>

            <h2 className="section-title">Dados de controle</h2>
            <div className="grid2">
              <div className="vital">
                <span className="lock">Médica</span>
                <small>Pressão</small>
                <b>{DEMO.controle.pressao}</b>
              </div>
              <div className="vital">
                <span className="lock">Médica</span>
                <small>Alergia</small>
                <b>{DEMO.controle.alergia}</b>
              </div>
              <div className="vital" style={{ gridColumn: "1 / -1" }}>
                <span className="lock">Médica</span>
                <small>Doenças crônicas</small>
                <b>{DEMO.controle.cronicas}</b>
              </div>
            </div>

            <form className="item historico" onSubmit={salvarHistorico}>
              <span className="src">Você pode atualizar</span>
              <label htmlFor="historico-familiar">Histórico familiar</label>
              <textarea
                id="historico-familiar"
                rows={2}
                maxLength={500}
                value={historico}
                onChange={(evento) => {
                  setHistorico(evento.target.value);
                  setHistoricoSalvo("");
                }}
              />
              <div className="row">
                <button className="btn" type="submit">Salvar histórico</button>
              </div>
              {historicoSalvo ? <p className="saved" role="status">{historicoSalvo}</p> : null}
            </form>
            <p className="demo-note">Interface de teste · dados clínicos de demonstração</p>
          </>
        ) : null}

        {aba === "consultas" ? (
          <>
            <h2 className="section-title">Consultas marcadas</h2>
            {DEMO.consultas.map((consulta) => (
              <article className="item" key={consulta.titulo}>
                <span className={`tag ${consulta.tom}`}>{consulta.status}</span>
                <h3>{consulta.titulo}</h3>
                <p>{consulta.local}<br />{consulta.quando}</p>
              </article>
            ))}
            <p className="demo-note">Dados de demonstração.</p>
          </>
        ) : null}

        {aba === "receitas" ? (
          <>
            <h2 className="section-title">Receitas e orientações</h2>
            {DEMO.receitas.map((receita) => (
              <article className="item" key={receita.titulo}>
                <span className={`tag ${receita.tom}`}>{receita.status}</span>
                <h3>{receita.titulo}</h3>
                <p>{receita.texto}</p>
              </article>
            ))}
            <p className="demo-note">Dados de demonstração.</p>
          </>
        ) : null}

        {aba === "vacinas" ? (
          <>
            <h2 className="section-title">Vacinas</h2>
            {DEMO.vacinas.map((vacina) => (
              <article className="item" key={vacina.titulo}>
                <span className={`tag ${vacina.tom}`}>{vacina.status}</span>
                <h3>{vacina.titulo}</h3>
                <p>{vacina.texto}</p>
              </article>
            ))}
            <p className="demo-note">Dados de demonstração.</p>
          </>
        ) : null}

        {aba === "eventos" ? (
          <>
            <h2 className="section-title">Eventos e campanhas</h2>
            {DEMO.eventos.map((evento) => (
              <article className="item" key={evento.titulo}>
                <span className={`tag ${evento.tom}`}>{evento.status}</span>
                <h3>{evento.titulo}</h3>
                <p>{evento.texto}</p>
              </article>
            ))}
            <p className="demo-note">Dados de demonstração.</p>
          </>
        ) : null}
      </div>
      <nav className="tabbar" aria-label="Navegação do app do paciente">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`tab-btn${aba === tab.id ? " on" : ""}`}
            aria-current={aba === tab.id ? "page" : undefined}
            onClick={() => setAba(tab.id)}
          >
            <Icone nome={tab.id} />
            {tab.rotulo}
          </button>
        ))}
      </nav>
    </div>
  );
}
