"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { criarCampanha, listarClientes, type Cliente } from "@todasaude/api-client";
import { clienteEscolhidoInicial } from "@/lib/cliente-cadastro";
import { mostrarAviso } from "../../../aviso";
import { garantirUsuarioDaSessao } from "../../profissionais/credencial";
import { esquecerToken } from "../../profissionais/sessao";
import { urlDaApiPublica, useSessao } from "../../profissionais/acesso";

const controle = {
  width: "100%",
  minHeight: 44,
  background: "#fff",
  border: "1px solid #cbd5e1",
  borderRadius: 10,
  padding: "10px 12px",
  boxSizing: "border-box" as const,
};

export default function PaginaNovaCampanha() {
  const router = useRouter();
  const { sessao } = useSessao();
  const [titulo, setTitulo] = useState("");
  const [subtitulo, setSubtitulo] = useState("");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [descricao, setDescricao] = useState("");
  const [exibirNaWeb, setExibirNaWeb] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [gravando, setGravando] = useState(false);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [clienteId, setClienteId] = useState("");
  const [ehAdmin, setEhAdmin] = useState(false);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    const token = sessao.token;
    void garantirUsuarioDaSessao().then((usuario) => {
      if (!ativo) return;
      const admin = usuario?.perfil === "admin";
      setEhAdmin(admin);
      if (!admin) return;
      void listarClientes(urlDaApiPublica(), token).then((resposta) => {
        if (!ativo) return;
        if (!resposta.ok) {
          if (resposta.status === 401) {
            esquecerToken();
            mostrarAviso("Sessão inválida.");
          } else mostrarAviso(resposta.mensagem);
          return;
        }
        setClientes(resposta.corpo);
        setClienteId(clienteEscolhidoInicial(resposta.corpo));
      });
    });
    return () => {
      ativo = false;
    };
  }, [sessao]);

  async function salvar() {
    if (sessao.estado !== "token") return;
    setGravando(true);
    const formulario = new FormData();
    formulario.set("titulo", titulo);
    formulario.set("subtitulo", subtitulo);
    formulario.set("inicio", inicio);
    formulario.set("fim", fim);
    formulario.set("descricao", descricao);
    formulario.set("exibirNaWeb", exibirNaWeb ? "true" : "false");
    if (arquivo) formulario.set("imagem", arquivo);
    const resposta = await criarCampanha(
      urlDaApiPublica(),
      sessao.token,
      formulario,
      ehAdmin ? clienteId || undefined : undefined,
    );
    if (!resposta.ok) {
      setGravando(false);
      if (resposta.status === 401) {
        esquecerToken();
        mostrarAviso("Sessão inválida.");
        return;
      }
      mostrarAviso(resposta.mensagem);
      return;
    }
    mostrarAviso("Campanha salva com sucesso.");
    router.push("/cadastros/campanhas");
  }

  if (sessao.estado === "falha") return <p>Sessão inválida.</p>;
  if (sessao.estado !== "token") return <p>Consultando a API…</p>;

  return (
    <>
      <div className="person">
        <h1>Nova campanha</h1>
      </div>
      <div className="panel">
        <form
          className="ficha-campanha"
          onSubmit={(evento) => {
            evento.preventDefault();
            void salvar();
          }}
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 16 }}
        >
          <style>{`
            .ficha-campanha input:focus,
            .ficha-campanha textarea:focus {
              outline: 3px solid #0369a1;
            }
          `}</style>
          {ehAdmin ? (
            <Campo rotulo="Cliente" cheio>
              <select
                style={controle}
                value={clienteId}
                onChange={(evento) => setClienteId(evento.target.value)}
              >
                <option value="">Selecione</option>
                {clientes.map((cliente) => (
                  <option key={cliente.id} value={cliente.id}>
                    {cliente.nome}
                  </option>
                ))}
              </select>
            </Campo>
          ) : null}
          <Campo rotulo="Título" cheio>
            <input
              style={controle}
              maxLength={120}
              value={titulo}
              onChange={(evento) => setTitulo(evento.target.value)}
            />
          </Campo>
          <Campo rotulo="Subtítulo" cheio>
            <input
              style={controle}
              maxLength={160}
              value={subtitulo}
              onChange={(evento) => setSubtitulo(evento.target.value)}
            />
          </Campo>
          <Campo rotulo="Início">
            <input
              style={controle}
              type="date"
              value={inicio}
              onChange={(evento) => setInicio(evento.target.value)}
            />
          </Campo>
          <Campo rotulo="Fim">
            <input style={controle} type="date" value={fim} onChange={(evento) => setFim(evento.target.value)} />
          </Campo>
          <Campo rotulo="Descrição" cheio>
            <textarea
              style={{ ...controle, minHeight: 120 }}
              maxLength={4000}
              value={descricao}
              onChange={(evento) => setDescricao(evento.target.value)}
            />
          </Campo>
          <label style={{ display: "flex", alignItems: "center", gap: 10, gridColumn: "1 / -1", marginTop: 16 }}>
            <input
              type="checkbox"
              checked={exibirNaWeb}
              onChange={(evento) => setExibirNaWeb(evento.target.checked)}
            />
            <span style={{ fontSize: 16, fontWeight: 700 }}>Exibir na web</span>
          </label>
          <Campo rotulo="Imagem do folder" cheio>
            <input
              style={controle}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(evento) => setArquivo(evento.target.files?.[0] ?? null)}
            />
            <span style={{ display: "block", marginTop: 6, fontSize: 14, color: "#475569" }}>
              JPEG, PNG ou WebP, até 5 MB
            </span>
          </Campo>
          <p style={{ gridColumn: "1 / -1", margin: "18px 0 0" }}>
            <button className="btn primary" type="submit" disabled={gravando}>
              Salvar campanha
            </button>
          </p>
        </form>
      </div>
    </>
  );
}

function Campo({ rotulo, cheio, children }: { rotulo: string; cheio?: boolean; children: ReactNode }) {
  return (
    <label style={{ display: "block", gridColumn: cheio ? "1 / -1" : undefined }}>
      <span style={{ display: "block", fontSize: 16, fontWeight: 700, margin: "14px 0 6px" }}>{rotulo}</span>
      {children}
    </label>
  );
}
