"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { sair } from "@todasaude/api-client";
import { limparDadosLocais } from "../offline/db";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";

export default function PrimeiroAcesso() {
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    let ativo = true;
    fetch(`${api}/v1/eu/cadastro`, { credentials: "include", cache: "no-store" })
      .then(async (resposta) => {
        if (!ativo) return;
        if (resposta.status === 401) {
          router.replace("/entrar");
          return;
        }
        if (!resposta.ok) {
          setErro("Não foi possível abrir o primeiro acesso. Tente entrar novamente.");
          setPronto(true);
          return;
        }
        const dados = (await resposta.json()) as { nome?: string; senhaTemporaria?: boolean };
        if (!dados.senhaTemporaria) {
          router.replace("/");
          return;
        }
        setNome(dados.nome ?? "");
        setPronto(true);
      })
      .catch(() => {
        if (!ativo) return;
        setErro("Não foi possível abrir o primeiro acesso. Tente entrar novamente.");
        setPronto(true);
      });
    return () => {
      ativo = false;
    };
  }, [router]);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    if (senha.length < 8 || senha.length > 128) {
      setErro("A senha nova precisa ter de 8 a 128 caracteres.");
      return;
    }
    if (senha !== confirmacao) {
      setErro("As senhas não conferem.");
      return;
    }
    setEnviando(true);
    try {
      const resposta = await fetch(`${api}/v1/sessao/senha`, {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ senhaNova: senha }),
      });
      const corpo = (await resposta.json().catch(() => null)) as { mensagem?: string } | null;
      if (!resposta.ok) {
        if (resposta.status === 401) {
          router.replace("/entrar");
          return;
        }
        setErro(corpo?.mensagem ?? "Não foi possível salvar a senha. Tente novamente.");
        return;
      }
      await limparDadosLocais().catch(() => undefined);
      router.replace("/");
      router.refresh();
    } catch {
      setErro("Não foi possível salvar a senha. Verifique a conexão e tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  async function sairDaConta() {
    await sair(api).catch(() => undefined);
    router.replace("/entrar");
  }

  return (
    <main className="login-screen">
      <section className="login-card" aria-labelledby="titulo-primeiro-acesso">
        <div className="login-brand">
          <div className="brand-mark" aria-hidden="true">TS</div>
          <div>
            <strong>Toda Saúde</strong>
            <span>App do paciente</span>
          </div>
        </div>
        <p className="login-eyebrow">Primeiro acesso</p>
        <h1 id="titulo-primeiro-acesso">Crie sua senha</h1>
        <p className="login-note">
          {nome ? `${nome}, ` : ""}defina uma senha só sua para entrar no app.
        </p>
        {pronto ? (
          <form onSubmit={aoEnviar} noValidate>
            <div className="field">
              <label htmlFor="senha-nova">Nova senha</label>
              <input
                id="senha-nova"
                name="senha-nova"
                type="password"
                autoComplete="new-password"
                placeholder="De 8 a 128 caracteres"
                value={senha}
                disabled={enviando}
                onChange={(evento) => setSenha(evento.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="senha-confirmacao">Confirme a nova senha</label>
              <input
                id="senha-confirmacao"
                name="senha-confirmacao"
                type="password"
                autoComplete="new-password"
                placeholder="Repita a senha"
                value={confirmacao}
                disabled={enviando}
                onChange={(evento) => setConfirmacao(evento.target.value)}
              />
            </div>
            {erro ? (
              <p className="login-error" role="alert">
                {erro}
              </p>
            ) : null}
            <button className="login-btn" type="submit" disabled={enviando}>
              {enviando ? "Salvando…" : "Salvar senha"}
            </button>
          </form>
        ) : (
          <p className="login-error" role="alert">{erro}</p>
        )}
        <p className="login-foot">
          <button
            type="button"
            className="link-btn"
            onClick={() => void sairDaConta()}
            disabled={enviando}
          >
            Sair e voltar ao login
          </button>
        </p>
      </section>
    </main>
  );
}
