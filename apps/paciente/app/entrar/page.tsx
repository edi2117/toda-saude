"use client";

import { useState, type FormEvent } from "react";

const CHAVE = "todasaude.paciente.token";

export default function Entrar() {
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setEnviando(true);
    const token = await abrirSessao(login, senha);
    setEnviando(false);
    if (!token) {
      setTexto("Login ou senha não conferem.");
      return;
    }
    sessionStorage.setItem(CHAVE, token);
    setTexto("Sessão aberta.");
  }

  return (
    <main>
      <h1>Entrar</h1>
      <form onSubmit={aoEnviar}>
        <label htmlFor="login">Login</label>
        <input id="login" value={login} onChange={(evento) => setLogin(evento.target.value)} />
        <label htmlFor="senha">Senha</label>
        <input
          id="senha"
          type="password"
          value={senha}
          onChange={(evento) => setSenha(evento.target.value)}
        />
        <button type="submit" disabled={enviando}>
          Entrar
        </button>
      </form>
      {texto ? <p>{texto}</p> : null}
      <p>
        <a href="/">Voltar</a>
      </p>
    </main>
  );
}

function urlDaAutenticacao() {
  return process.env.NEXT_PUBLIC_AUTENTICACAO_URL ?? "http://localhost:4020";
}

async function abrirSessao(login: string, senha: string) {
  let resposta: Response;
  try {
    resposta = await fetch(`${urlDaAutenticacao()}/v1/sessoes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ login, senha }),
    });
  } catch {
    return null;
  }
  if (!resposta.ok) return null;
  const json = (await resposta.json()) as { token?: unknown };
  return typeof json.token === "string" ? json.token : null;
}
