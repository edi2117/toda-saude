"use client";

import { useState } from "react";
import { contato } from "../textos";

const vazio = { nome: "", email: "", mensagem: "" };

export function Formulario() {
  const [valores, setValores] = useState(vazio);
  const [envio, setEnvio] = useState(false);
  const [nome, email, mensagem] = contato.rotulos;

  function aoClicar() {
    setValores(vazio);
    setEnvio(true);
  }

  return (
    <section>
      <div className="panel">
        <p className="kicker">{contato.kicker}</p>
        <h1>{contato.h1}</h1>
        <p className="lead">{contato.lead}</p>
        <label htmlFor="nome">{nome}</label>
        <input
          id="nome"
          type="text"
          autoComplete="name"
          value={valores.nome}
          onChange={(evento) => setValores({ ...valores, nome: evento.target.value })}
        />
        <label htmlFor="email">{email}</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          value={valores.email}
          onChange={(evento) => setValores({ ...valores, email: evento.target.value })}
        />
        <label htmlFor="mensagem">{mensagem}</label>
        <textarea
          id="mensagem"
          value={valores.mensagem}
          onChange={(evento) => setValores({ ...valores, mensagem: evento.target.value })}
        />
        <button className="btn primary submit" type="button" onClick={aoClicar}>
          {contato.botao}
        </button>
        {envio ? <p>{contato.aposEnvio}</p> : null}
      </div>
    </section>
  );
}
