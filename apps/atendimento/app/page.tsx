"use client";

import { useEffect, useState } from "react";
import { consultarAcesso } from "./credencial";
import { estadoGuardado, lerToken, lerUsuario } from "./sessao";
import { home } from "./textos";

export default function Page() {
  const [comSessao, setComSessao] = useState(false);
  const [saidaPendente, setSaidaPendente] = useState(false);

  useEffect(() => {
    let ativo = true;
    setSaidaPendente(new URLSearchParams(window.location.search).get("saida") === "pendente");

    const token = lerToken();
    const usuario = lerUsuario();
    if (token && estadoGuardado(token, usuario) === "ok") {
      void consultarAcesso(token, usuario?.papel, "sessao").then((decisao) => {
        if (ativo) setComSessao(decisao.tipo === "estacao");
      });
    }
    return () => {
      ativo = false;
    };
  }, []);

  return (
    <>
      <header className="shell">
        <div className="brand">
          <strong>Toda Saúde</strong>
          <span>Atendimento</span>
        </div>
      </header>
      <main>
        {saidaPendente ? (
          <p className="demo-faixa" role="status">
            {home.saidaPendente}
          </p>
        ) : null}
        <section className="hero">
          <p className="login-eyebrow">{home.kicker}</p>
          <h1>{home.h1}</h1>
          <p>{home.lead}</p>
          <a className="btn" href={comSessao ? "/estacao" : "/entrar"}>
            {comSessao ? home.abrir : home.entrar}
          </a>
        </section>
        <section className="papeis" aria-label="Papéis da equipe">
          {home.papeis.map((papel) => (
            <article className="papel-card" key={papel.titulo}>
              <h2>{papel.titulo}</h2>
              <p>{papel.texto}</p>
            </article>
          ))}
        </section>
      </main>
      <footer>
        <p className="login-foot">{home.rodape}</p>
      </footer>
    </>
  );
}
