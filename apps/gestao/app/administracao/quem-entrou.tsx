"use client";

import { useEffect, useState } from "react";
import { garantirUsuarioDaSessao } from "../cadastros/profissionais/credencial";
import type { UsuarioSessao } from "../cadastros/profissionais/sessao";

export function QuemEntrou({ compacto = false }: { compacto?: boolean }) {
  const [usuario, setUsuario] = useState<UsuarioSessao | null>(null);

  useEffect(() => {
    let ativo = true;
    void garantirUsuarioDaSessao().then((lido) => {
      if (ativo) setUsuario(lido);
    });
    return () => {
      ativo = false;
    };
  }, []);

  if (!usuario || (!usuario.nome && !usuario.email)) return null;

  return (
    <p className={compacto ? "quem compacto" : "quem"} data-usuario={usuario.email}>
      {usuario.nome ? <strong>{usuario.nome}</strong> : null}
      {usuario.email ? <small>{usuario.email}</small> : null}
    </p>
  );
}
