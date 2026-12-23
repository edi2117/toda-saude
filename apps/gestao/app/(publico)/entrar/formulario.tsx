"use client";

import { useState, type FormEvent } from "react";
import { autenticar } from "../../cadastros/profissionais/credencial";
import { entrar } from "../textos";

export function Formulario() {
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(false);
    setEnviando(true);
    const resultado = await autenticar(login, senha);
    setEnviando(false);
    if (resultado === "erro") {
      setErro(true);
      return;
    }
    if (resultado === "primeira-senha") {
      window.location.assign("/entrar/primeira-senha");
      return;
    }
    window.location.assign(entrar.destino);
  }

  return (
    <section>
      <div className="panel">
        <form onSubmit={aoEnviar}>
          <p className="kicker">{entrar.kicker}</p>
          <h1>{entrar.h1}</h1>
          <p className="lead">{entrar.lead}</p>
          {erro ? <p className="erro">{entrar.erro}</p> : null}
          <label htmlFor="login">{entrar.login}</label>
          <input
            id="login"
            name="username"
            type="text"
            autoComplete="username"
            value={login}
            onChange={(evento) => setLogin(evento.target.value)}
          />
          <label htmlFor="senha">{entrar.senha}</label>
          <input
            id="senha"
            name="password"
            type="password"
            autoComplete="current-password"
            value={senha}
            onChange={(evento) => setSenha(evento.target.value)}
          />
          <p className="hint">{entrar.esqueci}</p>
          <button className="btn primary submit" type="submit" disabled={enviando}>
            {entrar.botao}
          </button>
          <p className="hint">
            {entrar.hint} <a href={entrar.href}>{entrar.link}</a>.
          </p>
        </form>
      </div>
    </section>
  );
}
