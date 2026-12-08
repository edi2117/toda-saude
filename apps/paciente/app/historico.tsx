"use client";

import { useState } from "react";

interface HistoricoFamiliarProps {
  valorInicial: string;
}

export function HistoricoFamiliar({ valorInicial }: HistoricoFamiliarProps) {
  const [valor, setValor] = useState(valorInicial);
  const [aviso, setAviso] = useState<string | null>(null);

  return (
    <form
      className="item"
      onSubmit={(evento) => {
        evento.preventDefault();
        setAviso("Não foi possível gravar o histórico.");
      }}
    >
      <span className="src">Você pode atualizar</span>
      <label htmlFor="fam">Histórico familiar</label>
      <textarea id="fam" rows={2} value={valor} onChange={(evento) => setValor(evento.target.value)} />
      {aviso ? <p className="aviso" role="alert">{aviso}</p> : null}
      <div className="linha">
        <button className="btn" type="submit">Salvar histórico</button>
      </div>
    </form>
  );
}
