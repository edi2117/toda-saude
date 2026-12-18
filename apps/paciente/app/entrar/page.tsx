"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { entrar, sair } from "@todasaude/api-client";
import { limparDadosLocais } from "../offline/db";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";

export default function Entrar() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let ativo = true;
    fetch(`${api}/v1/eu/cadastro`, { credentials: "include", cache: "no-store" })
      .then((resposta) => {
        if (ativo && resposta.ok) router.replace("/");
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [router]);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const valorEmail = email.trim();
    if (!valorEmail || !senha) {
      setErro("Informe e-mail e senha.");
      return;
    }
    setErro("");
    setEnviando(true);
    try {
      const resposta = await entrar(api, valorEmail, senha);
      const corpo = (await resposta.json().catch(() => null)) as { papel?: string; mensagem?: string } | null;
      if (!resposta.ok) {
        if (resposta.status === 401) {
          setErro("E-mail ou senha não conferem.");
        } else if (resposta.status === 403) {
          setErro(corpo?.mensagem ?? "Esta conta está inativa ou sem acesso ao app do paciente.");
        } else if (resposta.status === 503) {
          setErro("Serviço de login indisponível. Tente novamente.");
        } else {
          setErro(corpo?.mensagem ?? "Não foi possível entrar. Tente novamente.");
        }
        return;
      }
      if (corpo?.papel !== "cidadao") {
        await sair(api).catch(() => undefined);
        setErro("Esta entrada é só para pacientes.");
        return;
      }
      await limparDadosLocais().catch(() => undefined);
      router.replace("/");
      router.refresh();
    } catch {
      setErro("Não foi possível entrar. Verifique a conexão e tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login-screen">
      <section className="login-card" aria-labelledby="titulo-entrar">
        <div className="login-brand">
          <div className="brand-mark" aria-hidden="true">TS</div>
          <div>
            <strong>Toda Saúde</strong>
            <span>App do paciente</span>
          </div>
        </div>
        <p className="login-eyebrow">Área do paciente</p>
        <h1 id="titulo-entrar">Entrar</h1>
        <form onSubmit={aoEnviar} noValidate>
          <div className="field">
            <label htmlFor="email">E-mail</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              placeholder="seu@email.com"
              value={email}
              disabled={enviando}
              onChange={(evento) => setEmail(evento.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="senha">Senha</label>
            <input
              id="senha"
              name="senha"
              type="password"
              autoComplete="current-password"
              placeholder="Sua senha"
              value={senha}
              disabled={enviando}
              onChange={(evento) => setSenha(evento.target.value)}
            />
          </div>
          {erro ? (
            <p className="login-error" role="alert">
              {erro}
            </p>
          ) : null}
          <button className="login-btn" type="submit" disabled={enviando}>
            {enviando ? "Entrando…" : "Entrar"}
          </button>
        </form>
        <p className="login-forgot">
          <a href="/esqueci-senha">Esqueceu a senha?</a>
        </p>
        <p className="login-foot">
          Fale com a equipe da sua unidade de saúde, caso tenha dúvidas.
        </p>
      </section>
    </main>
  );
}
