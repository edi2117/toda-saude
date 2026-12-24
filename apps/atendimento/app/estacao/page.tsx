"use client";

import { useEffect, useRef, useState } from "react";
import { consultarAcesso, revogar, sairDaEstacao } from "../credencial";
import {
  esquecerSessao,
  estadoGuardado,
  guardarSessao,
  lerToken,
  lerUsuario,
  type UsuarioAtendimento,
} from "../sessao";
import { estacao } from "../textos";
import { EstacaoView } from "./estacao-view";

const INTERVALO_RECONSULTA_MS = 60_000;

type Estado = "carregando" | "pronto" | "indisponivel" | "saindo";

export default function Estacao() {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [usuario, setUsuario] = useState<UsuarioAtendimento | null>(null);
  const [reconsultaFalhou, setReconsultaFalhou] = useState(false);
  const saindoRef = useRef(false);
  const emCursoRef = useRef(false);
  const ultimaConsultaRef = useRef(0);
  // Só a consulta mais recente decide; desmontar também avança o número e descarta a que estiver em curso.
  const consultaRef = useRef(0);

  async function consultar(origem: "abertura" | "segundo-plano") {
    const numero = ++consultaRef.current;
    const descartada = () => saindoRef.current || consultaRef.current !== numero;

    const token = lerToken();
    const guardado = lerUsuario();
    const situacao = estadoGuardado(token, guardado);
    if (!token || !guardado || situacao !== "ok") {
      setEstado("carregando");
      if (token) await revogar(token);
      if (descartada()) return;
      esquecerSessao();
      window.location.replace("/entrar");
      return;
    }

    emCursoRef.current = true;
    ultimaConsultaRef.current = Date.now();
    const decisao = await consultarAcesso(token, guardado.papel, "sessao");
    if (descartada()) return;
    emCursoRef.current = false;

    if (decisao.tipo === "indisponivel") {
      if (origem === "abertura") setEstado("indisponivel");
      else setReconsultaFalhou(true);
      return;
    }
    if (decisao.tipo === "estacao") {
      setReconsultaFalhou(false);
      if (origem === "segundo-plano") return;
      const atual = { ...guardado, papel: decisao.papel };
      if (atual.papel !== guardado.papel) guardarSessao(token, atual);
      setUsuario(atual);
      setEstado("pronto");
      return;
    }

    setEstado("carregando");
    if (decisao.tipo === "primeira-senha") {
      window.location.replace("/entrar/primeira-senha");
      return;
    }
    const confirmado = await revogar(token);
    if (descartada()) return;
    esquecerSessao();
    const motivo = decisao.motivo === "inativa" ? "inativa" : "sessao";
    window.location.replace(`/entrar?motivo=${motivo}${confirmado ? "" : "&saida=pendente"}`);
  }

  useEffect(() => {
    void consultar("abertura");
    return () => {
      consultaRef.current += 1;
    };
  }, []);

  useEffect(() => {
    function aoMudarVisibilidade() {
      if (document.visibilityState !== "visible" || estado !== "pronto") return;
      if (emCursoRef.current) return;
      if (Date.now() - ultimaConsultaRef.current <= INTERVALO_RECONSULTA_MS) return;
      void consultar("segundo-plano");
    }
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    return () => document.removeEventListener("visibilitychange", aoMudarVisibilidade);
  }, [estado]);

  useEffect(() => {
    // "Voltar" pode restaurar a página congelada, ainda em "Saindo…"; recarregar passa pela guarda de novo.
    function aoRestaurar(evento: PageTransitionEvent) {
      if (evento.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", aoRestaurar);
    return () => window.removeEventListener("pageshow", aoRestaurar);
  }, []);

  function tentarDeNovo() {
    setEstado("carregando");
    void consultar("abertura");
  }

  async function aoSair() {
    saindoRef.current = true;
    setEstado("saindo");
    const confirmado = await sairDaEstacao();
    window.location.assign(confirmado ? "/" : "/?saida=pendente");
  }

  if (estado === "pronto") {
    return (
      <>
        {reconsultaFalhou ? (
          <p className="demo-faixa" role="alert" style={{ margin: "14px 22px" }}>
            {estacao.reconsultaFalhou}
          </p>
        ) : null}
        <EstacaoView usuario={usuario} aoSair={aoSair} />
      </>
    );
  }

  if (estado === "indisponivel") {
    return (
      <main className="error-screen">
        <div className="erro-box">
          <h1>{estacao.erroSessao}</h1>
          <button className="login-btn" type="button" onClick={tentarDeNovo}>
            {estacao.tentar}
          </button>
          <p style={{ margin: "14px 0 0" }}>
            <button className="link-btn" type="button" onClick={() => void aoSair()}>
              {estacao.sair}
            </button>
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="load-screen" role="status">
      <div>
        <div className="spinner" aria-hidden="true" />
        {estado === "saindo" ? estacao.saindo : estacao.carregando}
      </div>
    </main>
  );
}
