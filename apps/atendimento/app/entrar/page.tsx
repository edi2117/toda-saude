"use client";

import { useState, type FormEvent } from "react";

const CHAVE = "todasaude.atendimento.token";

export default function Entrar() {
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setEnviando(true);
    const token = await abrirSessao(login, senha);
    if (!token) {
      setEnviando(false);
      setTexto("Login ou senha não conferem.");
      return;
    }
    sessionStorage.setItem(CHAVE, token);
    const frase = await fraseDeEu(token);
    setEnviando(false);
    setTexto(frase);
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
    </main>
  );
}

function urlDaAutenticacao() {
  return process.env.NEXT_PUBLIC_AUTENTICACAO_URL ?? "http://localhost:4020";
}

function urlDaApi() {
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";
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

async function fraseDeEu(token: string) {
  let resposta: Response;
  try {
    resposta = await fetch(`${urlDaApi()}/eu`, {
      headers: { authorization: `Bearer ${token}` },
    });
  } catch {
    return "A API ainda não respondeu.";
  }
  const texto = await resposta.text();
  let json: unknown = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    return "A API ainda não respondeu.";
  }
  if (!resposta.ok) {
    if (
      json &&
      typeof json === "object" &&
      "mensagem" in json &&
      typeof json.mensagem === "string"
    ) {
      return json.mensagem;
    }
    return "A API ainda não respondeu.";
  }
  const situacao =
    json && typeof json === "object" && "situacao" in json && typeof json.situacao === "string"
      ? json.situacao
      : "";
  if (situacao === "ativo") return "Senha definida.";
  if (situacao === "convite_pendente") return "A troca de senha não foi concluída.";
  return "Sessão inválida.";
}
