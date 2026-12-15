"use client";

import { useState } from "react";
import { cadastro } from "../textos";

const vazio = { tipo: "", grupo: "", responsavel: "", cargo: "", email: "" };

export function Formulario() {
  const [valores, setValores] = useState(vazio);
  const [pedido, setPedido] = useState(false);
  const [paraQuem, nomeGrupo, responsavel, cargo, email] = cadastro.rotulos;

  function aoClicar() {
    setValores(vazio);
    setPedido(true);
  }

  return (
    <section>
      <div className="panel largo">
        <p className="kicker">{cadastro.kicker}</p>
        <h1>{cadastro.h1}</h1>
        <p className="lead">{cadastro.lead}</p>
        <p>{cadastro.avisoPedido}</p>
        <label htmlFor="tipo">{paraQuem}</label>
        <select
          id="tipo"
          name="tipo"
          value={valores.tipo}
          onChange={(evento) => setValores({ ...valores, tipo: evento.target.value })}
        >
          <option value="">{cadastro.escolha}</option>
          {cadastro.tipos.map((tipo) => (
            <option key={tipo}>{tipo}</option>
          ))}
        </select>
        <label htmlFor="grupo">{nomeGrupo}</label>
        <input
          id="grupo"
          type="text"
          autoComplete="organization"
          value={valores.grupo}
          onChange={(evento) => setValores({ ...valores, grupo: evento.target.value })}
        />
        <label htmlFor="responsavel">{responsavel}</label>
        <input
          id="responsavel"
          type="text"
          autoComplete="name"
          value={valores.responsavel}
          onChange={(evento) => setValores({ ...valores, responsavel: evento.target.value })}
        />
        <label htmlFor="cargo">{cargo}</label>
        <input
          id="cargo"
          type="text"
          autoComplete="organization-title"
          value={valores.cargo}
          onChange={(evento) => setValores({ ...valores, cargo: evento.target.value })}
        />
        <label htmlFor="email">{email}</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          value={valores.email}
          onChange={(evento) => setValores({ ...valores, email: evento.target.value })}
        />
        <button className="btn primary submit" type="button" onClick={aoClicar}>
          {cadastro.botao}
        </button>
        {pedido ? <p>{cadastro.aposEnvio}</p> : null}
        <p className="hint">
          {cadastro.hint} <a href={cadastro.href}>{cadastro.link}</a>.
        </p>
      </div>
    </section>
  );
}
