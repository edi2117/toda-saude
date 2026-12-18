"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sair } from "@todasaude/api-client";
import { HomeView, type FichaPaciente } from "./home-view";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";

type Estado = "carregando" | "ok" | "erro";

export default function Page() {
  const router = useRouter();
  const [ficha, setFicha] = useState<FichaPaciente | null>(null);
  const [estado, setEstado] = useState<Estado>("carregando");
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let ativo = true;
    setEstado("carregando");
    setErro("");
    fetch(`${api}/v1/eu/cadastro`, { credentials: "include", cache: "no-store" })
      .then(async (resposta) => {
        if (!ativo) return;
        if (resposta.status === 401) {
          router.replace("/entrar");
          return;
        }
        if (!resposta.ok) {
          const corpo = (await resposta.json().catch(() => null)) as { mensagem?: string } | null;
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
        if (dados.senhaTemporaria) {
          router.replace("/primeiro-acesso");
          return;
        }
        setFicha(dados);
        setEstado("ok");
      })
      .catch(() => {
        if (!ativo) return;
        setErro("Não foi possível carregar seus dados. Tente novamente.");
        setEstado("erro");
      });
    return () => {
      ativo = false;
    };
  }, [router, tentativa]);

  async function sairDaConta() {
    await sair(api).catch(() => undefined);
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

  return <HomeView ficha={ficha} aoSair={sairDaConta} />;
}
