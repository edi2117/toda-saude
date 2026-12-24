"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  consultarAcesso,
  revogar,
  sairDaEstacao,
  trocarPrimeiraSenha,
} from "../../credencial";
import { useRecarregarAoVoltar } from "../../recarregar-ao-voltar";
import { esquecerSessao, estadoGuardado, lerToken, lerUsuario } from "../../sessao";
import { entrar, estacao, primeiraSenha } from "../../textos";
import { Cartao } from "../cartao";

type Tela =
  | { tipo: "carregando" }
  | { tipo: "formulario" }
  | { tipo: "fim"; mensagem: string; link: string; saidaPendente: boolean };

export default function PrimeiraSenha() {
  const [tela, setTela] = useState<Tela>({ tipo: "carregando" });
  const [senhaNova, setSenhaNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [saindo, setSaindo] = useState(false);

  useRecarregarAoVoltar();

  useEffect(() => {
    let ativo = true;

    async function conferirSessaoGuardada() {
      const token = lerToken();
      const usuario = lerUsuario();
      if (!token) {
        window.location.replace("/entrar");
        return;
      }
      if (estadoGuardado(token, usuario) === "orfa") {
        await revogar(token);
        esquecerSessao(token);
        if (ativo) window.location.replace("/entrar");
        return;
      }

      const decisao = await consultarAcesso(token, usuario?.papel, "sessao");
      if (!ativo) return;
      if (decisao.tipo === "primeira-senha") {
        setTela({ tipo: "formulario" });
      } else if (decisao.tipo === "estacao") {
        window.location.replace("/estacao");
      } else if (decisao.tipo === "indisponivel") {
        setTela(fim(estacao.erroSessao));
      } else {
        const confirmado = await revogar(token);
        esquecerSessao(token);
        const motivo = decisao.motivo === "inativa" ? "inativa" : "sessao";
        window.location.replace(
          `/entrar?motivo=${motivo}${confirmado ? "" : "&saida=pendente"}`,
        );
      }
    }

    void conferirSessaoGuardada();
    return () => {
      ativo = false;
    };
  }, []);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (senhaNova.length < 8 || senhaNova.length > 128) {
      setErro(primeiraSenha.tamanho);
      return;
    }
    if (senhaNova !== confirmacao) {
      setErro(primeiraSenha.diferentes);
      return;
    }
    setErro("");
    setEnviando(true);
    const resultado = await trocarPrimeiraSenha(senhaNova);
    setEnviando(false);
    if (resultado.tipo === "erro") {
      setErro(resultado.mensagem);
      return;
    }
    setSenhaNova("");
    setConfirmacao("");
    if (resultado.tipo === "ok") {
      setTela(fim(primeiraSenha.concluido, entrar.botao));
    } else if (resultado.tipo === "sessaoTerminou") {
      setTela(fim(entrar.sessaoTerminou));
    } else if (resultado.tipo === "encerrada") {
      setTela(fim(resultado.mensagem, primeiraSenha.voltar, resultado.revogacaoPendente));
    } else {
      setTela(fim(primeiraSenha.incerto, primeiraSenha.voltar, resultado.revogacaoPendente));
    }
  }

  async function aoVoltar() {
    setSaindo(true);
    const confirmado = await sairDaEstacao();
    window.location.assign(confirmado ? "/entrar" : "/entrar?saida=pendente");
  }

  if (tela.tipo === "carregando" || saindo) {
    return (
      <main className="load-screen" role="status">
        <div>
          <div className="spinner" aria-hidden="true" />
          {saindo ? estacao.saindo : estacao.carregando}
        </div>
      </main>
    );
  }

  if (tela.tipo === "fim") {
    return (
      <Cartao kicker={primeiraSenha.kicker} titulo={primeiraSenha.h1}>
        <div role="status">
          <p className="login-note">{tela.mensagem}</p>
          {tela.saidaPendente ? <p className="login-note">{entrar.saidaPendente}</p> : null}
        </div>
        <a className="login-btn" href="/entrar">
          {tela.link}
        </a>
      </Cartao>
    );
  }

  return (
    <Cartao kicker={primeiraSenha.kicker} titulo={primeiraSenha.h1}>
      <p className="login-note">{primeiraSenha.lead}</p>
      <form method="post" onSubmit={aoEnviar} noValidate>
        <div className="field">
          <label htmlFor="senha-nova">{primeiraSenha.nova}</label>
          <input
            id="senha-nova"
            name="senha-nova"
            type="password"
            autoComplete="new-password"
            value={senhaNova}
            disabled={enviando}
            onChange={(evento) => setSenhaNova(evento.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="confirmar-senha">{primeiraSenha.confirmar}</label>
          <input
            id="confirmar-senha"
            name="confirmar-senha"
            type="password"
            autoComplete="new-password"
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
          {enviando ? primeiraSenha.enviando : primeiraSenha.botao}
        </button>
      </form>
      <p className="login-foot">
        <button
          className="link-btn"
          type="button"
          disabled={enviando}
          onClick={() => void aoVoltar()}
        >
          {primeiraSenha.voltar}
        </button>
      </p>
    </Cartao>
  );
}

function fim(mensagem: string, link = primeiraSenha.voltar, saidaPendente = false): Tela {
  return { tipo: "fim", mensagem, link, saidaPendente };
}
