"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { criarUnidade } from "@todasaude/api-client";
import { mostrarAviso } from "../../../aviso";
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

export default function PaginaNovaUnidade() {
  const router = useRouter();
  const { sessao } = useSessao();
  const [nome, setNome] = useState("");
  const [endereco, setEndereco] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [horarioDeFuncionamento, setHorarioDeFuncionamento] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [gravando, setGravando] = useState(false);

  async function salvar() {
    if (sessao.estado !== "token") return;
    setGravando(true);
    const formulario = new FormData();
    formulario.set("nome", nome);
    formulario.set("endereco", endereco);
    formulario.set("telefone", telefone);
    formulario.set("email", email);
    formulario.set("horarioDeFuncionamento", horarioDeFuncionamento);
    if (responsavel.trim()) formulario.set("responsavel", responsavel.trim());
    if (arquivo) formulario.set("imagem", arquivo);
    const resposta = await criarUnidade(urlDaApiPublica(), sessao.token, formulario);
    setGravando(false);
    if (!resposta.ok) {
      if (resposta.status === 401) {
        esquecerToken();
        mostrarAviso("Sessão inválida.");
        return;
      }
      mostrarAviso(resposta.mensagem);
      return;
    }
    mostrarAviso("Unidade salva com sucesso.");
    router.push("/cadastros/unidades");
  }

  if (sessao.estado === "falha") return <p>Sessão inválida.</p>;
  if (sessao.estado !== "token") return <p>Consultando a API…</p>;

  return (
    <>
      <div className="person">
        <h1>Nova unidade</h1>
      </div>
      <div className="panel">
        <form
          className="ficha-unidade"
          onSubmit={(evento) => {
            evento.preventDefault();
            void salvar();
          }}
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 16 }}
        >
          <style>{`
            .ficha-unidade input:focus,
            .ficha-unidade textarea:focus {
              outline: 3px solid #0369a1;
            }
          `}</style>
          <Campo rotulo="Nome" cheio>
            <input
              style={controle}
              maxLength={120}
              value={nome}
              onChange={(evento) => setNome(evento.target.value)}
            />
          </Campo>
          <Campo rotulo="Endereço" cheio>
            <input
              style={controle}
              maxLength={200}
              value={endereco}
              onChange={(evento) => setEndereco(evento.target.value)}
            />
          </Campo>
          <Campo rotulo="Telefone">
            <input
              style={controle}
              maxLength={30}
              value={telefone}
              onChange={(evento) => setTelefone(evento.target.value)}
            />
          </Campo>
          <Campo rotulo="E-mail" cheio>
            <input
              style={controle}
              type="email"
              maxLength={120}
              value={email}
              onChange={(evento) => setEmail(evento.target.value)}
            />
          </Campo>
          <Campo rotulo="Horário de funcionamento" cheio>
            <input
              style={controle}
              maxLength={120}
              value={horarioDeFuncionamento}
              onChange={(evento) => setHorarioDeFuncionamento(evento.target.value)}
            />
          </Campo>
          <Campo rotulo="Responsável">
            <input
              style={controle}
              maxLength={120}
              value={responsavel}
              onChange={(evento) => setResponsavel(evento.target.value)}
            />
          </Campo>
          <Campo rotulo="Foto" cheio>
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
              Salvar unidade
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
