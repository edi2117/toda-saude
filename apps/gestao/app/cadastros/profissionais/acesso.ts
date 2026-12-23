"use client";

import { useEffect, useState } from "react";
import { entrar, urlDaApiPublica, type Sessao } from "./sessao";

export const SEM_PERMISSAO = "Sem permissão para cadastrar profissional.";
export { urlDaApiPublica };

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
