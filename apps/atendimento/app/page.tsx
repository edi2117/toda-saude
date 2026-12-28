"use client";

import { useEffect, useState } from "react";
import { consultarAcesso } from "./credencial";
import { LandingLume } from "./landing-lume";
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
    <LandingLume
      comSessao={comSessao}
      saidaPendente={saidaPendente}
      acaoTexto={comSessao ? home.abrir : home.entrar}
      acaoHref={comSessao ? "/estacao" : "/entrar"}
    />
  );
}
