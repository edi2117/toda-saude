"use client";

import { FormEvent, useState } from "react";
import { entrar, sair } from "@todasaude/api-client";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";

export default function Login() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setAviso(null);
    try {
      const resposta = await entrar(api, email, senha);
      const corpo = (await resposta.json()) as { papel?: string; mensagem?: string };
      if (!resposta.ok) {
        setAviso(corpo.mensagem ?? "Não foi possível entrar.");
        return;
      }
      if (corpo.papel !== "cidadao") {
        setAviso("Esta entrada não é do app do paciente.");
        await sair(api).catch(() => undefined);
      }
    } catch {
      setAviso("Não foi possível entrar.");
    }
  }

  return (
    <main>
      <h1>Entrar</h1>
      <form onSubmit={enviar}>
        <label>
          E-mail
          <input
            type="email"
            name="email"
            value={email}
            autoComplete="username"
            onChange={(evento) => setEmail(evento.target.value)}
          />
        </label>
        <label>
          Senha
          <input
            type="password"
            name="senha"
            value={senha}
            autoComplete="current-password"
            onChange={(evento) => setSenha(evento.target.value)}
          />
        </label>
        <button type="submit">Entrar</button>
      </form>
      {aviso ? <p>{aviso}</p> : null}
    </main>
  );
}
