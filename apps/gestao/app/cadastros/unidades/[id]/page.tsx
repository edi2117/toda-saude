"use client";

import { useParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { atualizarUnidade, obterUnidade, type Unidade } from "@todasaude/api-client";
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

export default function EditarUnidade() {
  const parametros = useParams<{ id: string }>();
  const id = parametros.id;
  const { sessao } = useSessao();
  const [nome, setNome] = useState("");
  const [endereco, setEndereco] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [horarioDeFuncionamento, setHorarioDeFuncionamento] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [fotoChave, setFotoChave] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [removerFoto, setRemoverFoto] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [pronta, setPronta] = useState(false);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void obterUnidade(urlDaApiPublica(), sessao.token, id).then((resposta) => {
      if (!ativo) return;
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          mostrarAviso("Sessão inválida.");
          return;
        }
        mostrarAviso(resposta.mensagem);
        return;
      }
      const u = resposta.corpo;
      setNome(u.nome);
      setEndereco(u.endereco);
      setTelefone(u.telefone);
      setEmail(u.email);
      setHorarioDeFuncionamento(u.horarioDeFuncionamento);
      setResponsavel(u.responsavel ?? "");
      setFotoChave(u.fotoChave);
      setPronta(true);
    });
    return () => {
      ativo = false;
    };
  }, [sessao, id]);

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
    if (removerFoto) formulario.set("removerFoto", "true");
    if (arquivo) formulario.set("imagem", arquivo);
    const resposta = await atualizarUnidade(urlDaApiPublica(), sessao.token, id, formulario);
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
    mostrarAviso("Unidade atualizada com sucesso.");
    setFotoChave(resposta.corpo.fotoChave);
    setRemoverFoto(false);
    setArquivo(null);
  }

  function excluirFoto() {
    setRemoverFoto(true);
    setFotoChave(null);
  }

  if (sessao.estado === "falha") return <p>Sessão inválida.</p>;
  if (!pronta) return <p>Consultando a API…</p>;

  return (
    <>
      <div className="person">
        <h1>{nome}</h1>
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
            {fotoChave ? (
              <>
                <img
                  src={`${urlDaApiPublica()}/unidades/${id}/foto`}
                  alt=""
                  width={96}
                  height={96}
                  className="rounded border"
                  style={{ marginBottom: 8 }}
                />
                <button
                  type="button"
                  onClick={excluirFoto}
                  disabled={gravando}
                  style={{
                    background: "#fee2e2",
                    border: "1px solid #fca5a5",
                    color: "#991b1b",
                    padding: "6px 12px",
                    borderRadius: 6,
                    fontSize: 14,
                    cursor: "pointer",
                  }}
                >
                  Excluir foto
                </button>
              </>
            ) : (
              <>
                <input
                  style={controle}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(evento) => setArquivo(evento.target.files?.[0] ?? null)}
                />
                <span style={{ display: "block", marginTop: 6, fontSize: 14, color: "#475569" }}>
                  JPEG, PNG ou WebP, até 5 MB
                </span>
              </>
            )}
          </Campo>
          <p style={{ gridColumn: "1 / -1", margin: "18px 0 0" }}>
            <button className="btn primary" type="submit" disabled={gravando}>
              Salvar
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
