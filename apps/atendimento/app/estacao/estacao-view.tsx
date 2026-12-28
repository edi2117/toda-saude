"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { UsuarioAtendimento } from "../sessao";
import { estacao } from "../textos";
import {
  CAMPOS_CONDUTA,
  OFICIOS,
  PACIENTES_DEMO,
  ROTULO_PAPEL,
  TIPOS_CONDUTA,
  TITULOS_COPILOTO,
  aplicarConduta,
  filtrarFila,
  oficioInicial,
  type CampoConduta,
  type Oficio,
  type PacienteDemo,
  type TipoConduta,
} from "./demo";

type Props = { usuario: UsuarioAtendimento | null; aoSair: () => void | Promise<void> };

export function EstacaoView({ usuario, aoSair }: Props) {
  const [pacientes, setPacientes] = useState(() => structuredClone(PACIENTES_DEMO));
  const [pacienteId, setPacienteId] = useState("mariana");
  const [oficio, setOficio] = useState<Oficio>(() => oficioInicial(usuario?.papel));
  const [busca, setBusca] = useState("");
  const [tipoConduta, setTipoConduta] = useState<TipoConduta>("evolucao");
  const [campos, setCampos] = useState(() => camposVazios("evolucao"));
  const [orientacao, setOrientacao] = useState("");
  const [erro, setErro] = useState("");
  // Objeto, e não texto: dois avisos iguais seguidos reiniciam os 3 s.
  const [aviso, setAviso] = useState<{ texto: string } | null>(null);

  useEffect(() => {
    if (!aviso) return;
    const relogio = setTimeout(() => setAviso(null), 3_000);
    return () => clearTimeout(relogio);
  }, [aviso]);

  const paciente = pacientes.find(({ id }) => id === pacienteId) ?? pacientes[0]!;
  const fila = filtrarFila(pacientes, busca);
  const pendencias = paciente.recomendacoes.filter(({ status }) => status === "Pendente");
  const semRoteiro = usuario?.papel === "odontologia" || usuario?.papel === "apoio";

  function limparFormulario(tipo: TipoConduta) {
    setCampos(camposVazios(tipo));
    setOrientacao("");
    setErro("");
  }

  function escolherPaciente(id: string) {
    if (id === pacienteId) return;
    setPacienteId(id);
    limparFormulario(tipoConduta);
  }

  function escolherTipo(tipo: TipoConduta) {
    setTipoConduta(tipo);
    setCampos(camposVazios(tipo));
    setErro("");
  }

  function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const resultado = aplicarConduta(
      paciente,
      { tipo: tipoConduta, ...campos, orientacao },
      oficio,
      usuario?.nome ?? "",
      usuario ? ROTULO_PAPEL[usuario.papel] : "",
    );
    if (resultado.tipo === "erro") {
      setErro(resultado.mensagem);
      return;
    }
    setPacientes((lista) =>
      lista.map((item) => (item.id === resultado.paciente.id ? resultado.paciente : item)),
    );
    limparFormulario(tipoConduta);
    setAviso({ texto: resultado.aviso });
  }

  return (
    <>
      <header className="shell">
        <div className="brand">
          <strong>Toda Saúde</strong>
          <span>Estação de atendimento</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {usuario ? (
            <div className="brand">
              <strong>{usuario.nome || usuario.email}</strong>
              <span>{ROTULO_PAPEL[usuario.papel]}</span>
            </div>
          ) : null}
          <button className="btn-ghost" type="button" onClick={() => void aoSair()}>
            {estacao.sair}
          </button>
        </div>
      </header>

      <div className="demo-faixa" role="note" style={{ margin: "14px 22px 0" }}>
        <strong>{estacao.demoTitulo}</strong> {estacao.demoTexto}
      </div>

      <main className="desk">
        <div className="toprow">
          <section className="panel">
            <h2>Estação de atendimento</h2>
            <p className="hint">O copiloto muda com o ofício. O prontuário é o mesmo.</p>
            <div className="role">
              {OFICIOS.map(([id, rotulo]) => (
                <button
                  key={id}
                  type="button"
                  className={id === oficio ? "on" : undefined}
                  aria-pressed={id === oficio}
                  onClick={() => setOficio(id)}
                >
                  {rotulo}
                </button>
              ))}
            </div>
            {semRoteiro ? (
              <p className="hint" style={{ marginTop: 10 }}>
                {estacao.oficioAviso(rotuloDoOficio(oficioInicial(usuario.papel)))}
              </p>
            ) : null}
          </section>
          <aside className="sync">
            <b>{estacao.syncTitulo}</b>
            <br />
            {estacao.syncTexto(paciente.short)}
          </aside>
        </div>

        <div className="split">
          <aside className="panel">
            <h2>Fila do dia</h2>
            <p className="hint">Busca por nome, CNS ou bairro</p>
            <input
              className="search"
              aria-label="Buscar na fila"
              placeholder="Buscar"
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
            />
            {fila.map((item) => (
              <button
                key={item.id}
                type="button"
                className={item.id === paciente.id ? "qbtn on" : "qbtn"}
                aria-pressed={item.id === paciente.id}
                onClick={() => escolherPaciente(item.id)}
              >
                <span>
                  <b>{item.name}</b>
                  <span>{item.age}</span>
                </span>
                <Selo status={item.status} sadio="Promoção" monitorado="Prevenção" />
              </button>
            ))}
            {fila.length === 0 ? <p className="hint">Ninguém na fila com essa busca.</p> : null}
          </aside>

          <section className="panel">
            <div className="person">
              <div>
                <h2>{paciente.name}</h2>
                <p className="hint">
                  {`${paciente.age} · CNS ${paciente.cns} · ${paciente.district} · Tipo sanguíneo ${paciente.blood}`}
                </p>
              </div>
              <Selo status={paciente.status} sadio="Perfil sadio" monitorado="Monitorado" />
            </div>
            <p className="hint">{`Linha de cuidado: ${paciente.program}. ${paciente.ai}`}</p>

            <div className="copilot">
              <strong>{TITULOS_COPILOTO[oficio]}</strong>
              <ul>
                {paciente.copilot[oficio].map((alerta) => (
                  <li key={alerta}>{alerta}</li>
                ))}
              </ul>
            </div>

            <form onSubmit={salvar} style={{ marginTop: 14 }}>
              <label htmlFor="conduta">Conduta</label>
              <select
                id="conduta"
                value={tipoConduta}
                onChange={(evento) => escolherTipo(evento.target.value as TipoConduta)}
              >
                {TIPOS_CONDUTA.map(([valor, rotulo]) => (
                  <option key={valor} value={valor}>
                    {rotulo}
                  </option>
                ))}
              </select>
              <div className="fields">
                {CAMPOS_CONDUTA[tipoConduta].map((campo, _, { length }) => (
                  <div
                    key={`${tipoConduta}-${campo.chave}`}
                    style={length === 1 ? { gridColumn: "1 / -1" } : undefined}
                  >
                    <label htmlFor={campo.chave}>{campo.rotulo}</label>
                    <Campo
                      campo={campo}
                      valor={campos[campo.chave]}
                      aoMudar={(valor) =>
                        setCampos((atuais) => ({ ...atuais, [campo.chave]: valor }))
                      }
                    />
                  </div>
                ))}
              </div>
              <label htmlFor="orientacao">Orientação ao paciente e à equipe</label>
              <textarea
                id="orientacao"
                required
                placeholder="Descreva a conduta"
                value={orientacao}
                onChange={(evento) => setOrientacao(evento.target.value)}
              />
              <p className="hint">{estacao.condutaRessalva}</p>
              {erro ? (
                <p className="login-error" role="alert" style={{ margin: "10px 0 0" }}>
                  {erro}
                </p>
              ) : null}
              <div className="row">
                <button className="btn" type="submit">
                  Salvar na demonstração
                </button>
              </div>
            </form>

            <div className="section-title">Prescrições</div>
            {paciente.prescricoes.map((item) => (
              <div className="note" key={item.id}>
                <b>{item.name}</b>
                <p className="hint">{`${item.dosage} · validade: ${item.until}`}</p>
              </div>
            ))}

            <div className="section-title">Pendências</div>
            {pendencias.map((item) => (
              <div className="note" key={item.id}>
                <span className="tag amber">{item.cat}</span> <b>{item.title}</b>{" "}
                <span className="hint">{item.due}</span>
              </div>
            ))}
            {pendencias.length === 0 ? <p className="hint">Sem pendências.</p> : null}

            <div className="section-title">Linha do tempo</div>
            {paciente.notes.map((nota, indice) => (
              // Entradas novas vão para o topo: contar a partir do fim mantém a chave estável.
              <div className="note" key={paciente.notes.length - indice}>
                <span className="tag teal">{nota.role}</span> <b>{nota.author}</b>{" "}
                <span className="hint">{nota.date}</span>
                <p className="hint">{nota.text}</p>
              </div>
            ))}
          </section>
        </div>
      </main>

      <div className="toast" role="status">
        {aviso?.texto}
      </div>
    </>
  );
}

function Selo({
  status,
  sadio,
  monitorado,
}: {
  status: PacienteDemo["status"];
  sadio: string;
  monitorado: string;
}) {
  return status === "sadio" ? (
    <span className="tag teal">{sadio}</span>
  ) : (
    <span className="tag amber">{monitorado}</span>
  );
}

function Campo({
  campo,
  valor,
  aoMudar,
}: {
  campo: CampoConduta;
  valor: string;
  aoMudar: (valor: string) => void;
}) {
  if (campo.tipo === "select") {
    return (
      <select id={campo.chave} value={valor} onChange={(evento) => aoMudar(evento.target.value)}>
        {campo.opcoes.map(([opcao, rotulo]) => (
          <option key={opcao} value={opcao}>
            {rotulo}
          </option>
        ))}
      </select>
    );
  }
  return (
    <input
      id={campo.chave}
      required
      placeholder={campo.placeholder}
      value={valor}
      onChange={(evento) => aoMudar(evento.target.value)}
    />
  );
}

/** Campo de escolha começa na primeira opção, para o que a tela mostra ser o que é salvo. */
function camposVazios(tipo: TipoConduta): { campo1: string; campo2: string } {
  const vazios = { campo1: "", campo2: "" };
  for (const campo of CAMPOS_CONDUTA[tipo]) {
    if (campo.tipo === "select") vazios[campo.chave] = campo.opcoes[0]?.[0] ?? "";
  }
  return vazios;
}

function rotuloDoOficio(oficio: Oficio): string {
  return OFICIOS.find(([id]) => id === oficio)?.[1] ?? "";
}
