"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listarCampanhas, type Campanha } from "@todasaude/api-client";
import { Button } from "@/components/ui/button";
import { ListaCampanhas } from "@/components/lista-campanhas";
import { garantirUsuarioDaSessao } from "../profissionais/credencial";
import { esquecerToken } from "../profissionais/sessao";
import { urlDaApiPublica, useSessao } from "../profissionais/acesso";

export default function PaginaCampanhas() {
  const { sessao } = useSessao();
  const [ehAdmin, setEhAdmin] = useState(false);
  const [campanhas, setCampanhas] = useState<Campanha[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [negado, setNegado] = useState<string | null>(null);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void garantirUsuarioDaSessao().then((usuario) => {
      if (ativo) setEhAdmin(usuario?.perfil === "admin");
    });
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

  if (sessao.estado === "falha") return <p className="text-destructive" role="alert">Sessão inválida.</p>;
  if (negado) return <p className="text-destructive" role="alert">{negado}</p>;
  if (sessao.estado !== "token" || campanhas === null) {
    if (erro) return <p className="text-destructive" role="alert">{erro}</p>;
    return <p className="text-muted-foreground">Consultando a API…</p>;
  }

  return (
    <>
      <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">Campanhas</h1>
        <Button asChild size="lg">
          <Link href="/cadastros/campanhas/novo">Nova campanha</Link>
        </Button>
      </div>
      {erro ? <p className="mb-3 text-sm text-destructive" role="alert">{erro}</p> : null}
      <ListaCampanhas
        campanhas={campanhas}
        base={urlDaApiPublica()}
        token={sessao.token}
        mostrarCliente={ehAdmin}
      />
    </>
  );
}
