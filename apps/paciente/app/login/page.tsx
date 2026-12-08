"use client";

import { entrar, sair } from "@todasaude/api-client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { decidirEntrada, type DecisaoEntrada } from "../../lib/entrada";

const inicial: DecisaoEntrada = { destino: null, mensagem: null, encerrarSessao: false };

export default function LoginPage() {
  const router = useRouter();
  const [estado, acao, pendente] = useActionState(async (_atual: DecisaoEntrada, dados: FormData) => {
    const email = String(dados.get("email") ?? "");
    const senha = String(dados.get("senha") ?? "");
    const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";
    const resposta = await entrar(base, email, senha);
    const decisao = decidirEntrada(resposta.status, resposta.corpo);
    if (decisao.encerrarSessao) {
      try {
        await sair(base);
      } catch {
        return decisao;
      }
    }
    return decisao;
  }, inicial);

  useEffect(() => {
    if (estado.destino) router.push(estado.destino);
  }, [estado.destino, router]);

  return (
    <main className="coluna">
      <form className="entrada" action={acao}>
        <h1>Entrar</h1>
        <p>Use o e-mail e a senha da sua conta.</p>
        <label className="campo">
          E-mail
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label className="campo">
          Senha
          <input name="senha" type="password" autoComplete="current-password" required />
        </label>
        {estado.mensagem ? <p className="aviso" role="alert">{estado.mensagem}</p> : null}
        <div className="linha">
          <button className="btn" type="submit" disabled={pendente}>
            {pendente ? "Entrando…" : "Entrar"}
          </button>
          <a className="btn-ghost" href="/">Início</a>
        </div>
      </form>
    </main>
  );
}
