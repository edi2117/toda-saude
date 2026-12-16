"use client";

import { useEffect, useState } from "react";
import { entrar, type Sessao } from "./sessao";

export const SEM_PERMISSAO = "Sem permissão para cadastrar profissional.";

export function urlDaApiPublica() {
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";
}

export function useSessao() {
  const [sessao, setSessao] = useState<Sessao>({ estado: "redirecionando" });

  useEffect(() => {
    let ativo = true;
    void entrar().then((resultado) => {
      if (ativo) setSessao(resultado);
    });
    return () => {
      ativo = false;
    };
  }, []);

  return { sessao };
}
