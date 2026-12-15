"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listarCampanhas, type Campanha } from "@todasaude/api-client";
import { esquecerToken } from "../profissionais/sessao";
import { urlDaApiPublica, useSessao } from "../profissionais/acesso";

function dataBr(valor: string) {
  return valor.split("-").reverse().join("/");
}

export default function PaginaCampanhas() {
  const { sessao } = useSessao();
  const [campanhas, setCampanhas] = useState<Campanha[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [negado, setNegado] = useState<string | null>(null);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void listarCampanhas(urlDaApiPublica(), sessao.token).then((resposta) => {
      if (!ativo) return;
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
          return;
        }
        if (resposta.status === 403) setNegado(resposta.mensagem);
        else setErro(resposta.mensagem);
        return;
      }
      setCampanhas(resposta.corpo);
    });
    return () => {
      ativo = false;
    };
  }, [sessao]);

  if (sessao.estado === "falha") return <p>Sessão inválida.</p>;
  if (negado) return <p>{negado}</p>;
  if (sessao.estado !== "token" || campanhas === null) {
    if (erro) return <p>{erro}</p>;
    return <p>Consultando a API…</p>;
  }

  return (
    <>
      <div className="person">
        <h1>Campanhas</h1>
        <Link className="btn primary" href="/cadastros/campanhas/novo">Nova campanha</Link>
      </div>
      <div className="panel">
        {erro ? <p>{erro}</p> : null}
        {campanhas.length === 0 ? (
          <p>Nenhuma campanha cadastrada.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Título</th>
                <th>Início</th>
                <th>Fim</th>
                <th>Folder</th>
                <th>Exibir na web</th>
              </tr>
            </thead>
            <tbody>
              {campanhas.map((campanha) => (
                <tr key={campanha.id}>
                  <td>{campanha.titulo}</td>
                  <td>{dataBr(campanha.inicio)}</td>
                  <td>{dataBr(campanha.fim)}</td>
                  <td>{campanha.temImagem ? "Sim" : "Não"}</td>
                  <td>{campanha.exibirNaWeb ? "Sim" : "Não"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
