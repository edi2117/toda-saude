"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { consultarAcesso, entrarComSenha, revogar } from "../credencial";
import { esquecerSessao, estadoGuardado, lerToken, lerUsuario } from "../sessao";
import { entrar, estacao } from "../textos";
import { Cartao } from "./cartao";

export default function Entrar() {
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [saidaPendente, setSaidaPendente] = useState(false);
  const [semConfirmar, setSemConfirmar] = useState(false);
  // Cada objeto novo refaz a consulta; `navegar: false` confere a sessão sem tirar a pessoa do formulário.
  const [conferencia, setConferencia] = useState({ navegar: true });
  const [enviando, setEnviando] = useState(false);
  // Quem envia o formulário escolheu entrar com outra credencial: a consulta que estava em curso não decide mais.
  const enviosRef = useRef(0);

  useEffect(() => {
    const parametros = new URLSearchParams(window.location.search);
    const motivo = parametros.get("motivo");
    if (motivo === "sessao") setAviso(entrar.sessaoTerminou);
    if (motivo === "inativa") setAviso(entrar.erroInativa);
    if (parametros.get("saida") === "pendente") setSaidaPendente(true);
  }, []);

  useEffect(() => {
    let ativo = true;
    const envios = enviosRef.current;

    async function conferirSessaoGuardada() {
      const token = lerToken();
      const usuario = lerUsuario();
      if (!token) return;
      if (estadoGuardado(token, usuario) === "orfa") {
        await revogar(token);
        esquecerSessao(token);
        return;
      }

      const decisao = await consultarAcesso(token, usuario?.papel, "sessao");
      // O formulário pode ter sido enviado, ou já ter guardado outra sessão, enquanto a consulta corria.
      if (!ativo || enviosRef.current !== envios || lerToken() !== token) return;
      if (decisao.tipo === "estacao") {
        if (conferencia.navegar) window.location.assign("/estacao");
      } else if (decisao.tipo === "primeira-senha") {
        if (conferencia.navegar) window.location.assign("/entrar/primeira-senha");
      } else if (decisao.tipo === "indisponivel") {
        setSemConfirmar(true);
      } else {
        const confirmado = await revogar(token);
        const trocouDeSessao = lerToken() !== token;
        esquecerSessao(token);
        if (!ativo || enviosRef.current !== envios || trocouDeSessao) return;
        setAviso(decisao.motivo === "inativa" ? entrar.erroInativa : entrar.sessaoTerminou);
        if (!confirmado) setSaidaPendente(true);
      }
    }

    void conferirSessaoGuardada();
    return () => {
      ativo = false;
    };
  }, [conferencia]);

  // O envio descartou a consulta em curso. Se ele falhou, a sessão antiga ainda guardada precisa de decisão.
  function conferirDepoisDaFalha() {
    if (!lerToken()) return;
    setSemConfirmar(false);
    setConferencia({ navegar: false });
  }

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setAviso("");
    setSaidaPendente(false);
    const loginInformado = login.trim();
    if (!loginInformado || !senha) {
      setErro(entrar.erroCredencial);
      return;
    }
    setErro("");
    enviosRef.current += 1;
    setEnviando(true);
    try {
      const resultado = await entrarComSenha(loginInformado, senha);
      if (resultado.tipo === "erro") {
        setErro(resultado.mensagem);
        setSaidaPendente(resultado.revogacaoPendente === true);
        conferirDepoisDaFalha();
        return;
      }
      // O botão "voltar" do navegador pode devolver esta tela como estava.
      setSenha("");
      window.location.assign(
        resultado.tipo === "estacao" ? "/estacao" : "/entrar/primeira-senha",
      );
    } catch {
      setErro(entrar.erroServico);
      conferirDepoisDaFalha();
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Cartao kicker={entrar.kicker} titulo={entrar.h1}>
      {aviso ? (
        <p className="login-note" role="status">
          {aviso}
        </p>
      ) : null}
      {saidaPendente ? (
        <p className="login-note" role="status">
          {entrar.saidaPendente}
        </p>
      ) : null}
      {semConfirmar ? (
        <p className="login-note" role="status">
          {estacao.erroSessao}{" "}
          <button
            className="link-btn"
            type="button"
            disabled={enviando}
            onClick={() => {
              setSemConfirmar(false);
              setConferencia({ navegar: true });
            }}
          >
            {estacao.tentar}
          </button>
        </p>
      ) : null}
      {/* Antes de o JavaScript carregar, o envio é o nativo: em GET, a senha iria para a URL. */}
      <form method="post" onSubmit={aoEnviar} noValidate>
        <div className="field">
          <label htmlFor="login">{entrar.login}</label>
          <input
            id="login"
            name="login"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby="login-dica"
            value={login}
            disabled={enviando}
            onChange={(evento) => setLogin(evento.target.value)}
          />
          <p className="login-note" id="login-dica">
            {entrar.loginDica}
          </p>
        </div>
        <div className="field">
          <label htmlFor="senha">{entrar.senha}</label>
          <input
            id="senha"
            name="senha"
            type="password"
            autoComplete="current-password"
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
          {enviando ? entrar.enviando : entrar.botao}
        </button>
      </form>
      <p className="login-foot">{entrar.esqueci}</p>
    </Cartao>
  );
}
