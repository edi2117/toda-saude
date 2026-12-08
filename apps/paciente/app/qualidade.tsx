"use client";

import { useState } from "react";

interface QualidadeDeVidaProps {
  nota: string | null;
}

export function QualidadeDeVida({ nota }: QualidadeDeVidaProps) {
  const [aberta, setAberta] = useState(false);

  return (
    <button type="button" className="vital toque" onClick={() => setAberta((valor) => !valor)}>
      <small>Qualidade de vida</small>
      <b>{nota ?? "Sem nota"}</b>
      <p className="hint">{aberta ? "Ainda não há pontuação." : "Toque para ver as pontuações"}</p>
    </button>
  );
}
