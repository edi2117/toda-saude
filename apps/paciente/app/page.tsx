"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sair } from "@todasaude/api-client";
import { HomeView } from "./home-view";
import type { FichaPaciente } from "./ficha";
import { gravarPerfil, lerPerfil, limparDadosLocais, type PerfilCache } from "./offline/db";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";

type Estado = "carregando" | "ok" | "erro";

export default function Page() {
  const router = useRouter();
  const [ficha, setFicha] = useState<FichaPaciente | null>(null);
  const [estado, setEstado] = useState<Estado>("carregando");
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const [semConexao, setSemConexao] = useState(false);
  const [sincronizadoEm, setSincronizadoEm] = useState<string | null>(null);

  useEffect(() => {
    const atualizarConexao = () => setSemConexao(!navigator.onLine);
    atualizarConexao();
    window.addEventListener("online", atualizarConexao);
    window.addEventListener("offline", atualizarConexao);
    return () => {
      window.removeEventListener("online", atualizarConexao);
      window.removeEventListener("offline", atualizarConexao);
    };
  }, []);

  useEffect(() => {
    const aoVoltarOnline = () => {
      if (navigator.onLine) setTentativa((valor) => valor + 1);
    };
    window.addEventListener("online", aoVoltarOnline);
    return () => window.removeEventListener("online", aoVoltarOnline);
  }, []);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      let cache: PerfilCache | null = null;
      try {
        cache = await lerPerfil();
      } catch {
        cache = null;
      }
      if (!ativo) return;
      if (cache) {
        setFicha(cache.ficha);
        setSincronizadoEm(cache.sincronizadoEm);
        setEstado("ok");
      } else {
        setEstado("carregando");
      }
      setErro("");

      try {
        const resposta = await fetch(`${api}/v1/eu/cadastro`, {
          credentials: "include",
          cache: "no-store",
        });
        if (!ativo) return;
        if (resposta.status === 401) {
          await limparDadosLocais().catch(() => undefined);
          router.replace("/entrar");
          return;
        }
        if (!resposta.ok) {
          const corpo = (await resposta.json().catch(() => null)) as { mensagem?: string } | null;
          await limparDadosLocais().catch(() => undefined);
          setFicha(null);
          setErro(
            corpo?.mensagem ??
              (resposta.status === 403
                ? "Esta conta não está ativa para o app do paciente."
                : "Não foi possível carregar seus dados. Tente novamente."),
          );
          setEstado("erro");
          return;
        }
        const dados = (await resposta.json()) as FichaPaciente;
        if (!ativo) return;
        if (dados.senhaTemporaria) {
          await limparDadosLocais().catch(() => undefined);
          router.replace("/primeiro-acesso");
          return;
        }
        const agora = new Date().toISOString();
        setFicha(dados);
        setSincronizadoEm(agora);
        setSemConexao(false);
        setEstado("ok");
        await gravarPerfil({ ficha: dados, sincronizadoEm: agora }).catch(() => undefined);
      } catch {
        if (!ativo) return;
        if (cache) {
          setFicha(cache.ficha);
          setSincronizadoEm(cache.sincronizadoEm);
          setSemConexao(true);
          setEstado("ok");
        } else {
          setErro(
            navigator.onLine
              ? "Não foi possível carregar seus dados. Tente novamente."
              : "Sem conexão e sem dados salvos neste dispositivo. Conecte-se para abrir o app.",
          );
          setEstado("erro");
        }
      }
    }
    void carregar();
    return () => {
      ativo = false;
    };
  }, [router, tentativa]);

  async function sairDaConta() {
    await sair(api).catch(() => undefined);
    await limparDadosLocais().catch(() => undefined);
    router.replace("/entrar");
    router.refresh();
  }

  if (estado === "carregando") {
    return (
      <main className="load-screen" role="status" aria-live="polite">
        <div>
          <div className="spinner" aria-hidden="true" />
          Carregando sua saúde…
        </div>
      </main>
    );
  }

  if (estado === "erro" || !ficha) {
    return (
      <main className="error-screen">
        <section className="erro-box">
          <h1>Não foi possível abrir o app</h1>
          <p>{erro || "Tente novamente em instantes."}</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn" type="button" onClick={() => setTentativa((valor) => valor + 1)}>
              Tentar novamente
            </button>
            <button className="btn-ghost" type="button" onClick={() => void sairDaConta()}>
              Sair
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <HomeView
      ficha={ficha}
      aoSair={sairDaConta}
      semConexao={semConexao}
      sincronizadoEm={sincronizadoEm}
    />
  );
}
