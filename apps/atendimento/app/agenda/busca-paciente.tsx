"use client";

import { useEffect, useRef, useState } from "react";
import { buscarPacientes, type PacienteAgenda } from "@todasaude/api-client";
import { urlDaApi } from "../sessao";
import type { TratarFalha } from "./agenda";
import { CadastroRapido } from "./cadastro-rapido";
import { formatarCpf } from "./eventos";

const MINIMO = 3;
const ESPERA = 300;

type Situacao =
  | { tipo: "parada" }
  | { tipo: "buscando" }
  | { tipo: "pronta"; pacientes: PacienteAgenda[] }
  | { tipo: "falha"; mensagem: string };

export function BuscaPaciente({
  token,
  focar,
  aoFixar,
  tratarFalha,
}: {
  token: string;
  focar: boolean;
  aoFixar: (paciente: PacienteAgenda) => void;
  tratarFalha: TratarFalha;
}) {
  const [texto, setTexto] = useState("");
  const [situacao, setSituacao] = useState<Situacao>({ tipo: "parada" });
  const [cadastrando, setCadastrando] = useState(false);
  const consulta = useRef(0);
  const termo = texto.normalize("NFC").trim();

  useEffect(() => {
    setSituacao({ tipo: "parada" });
    const espera =
      termo.length >= MINIMO ? setTimeout(() => void buscar(termo), ESPERA) : undefined;
    return () => {
      clearTimeout(espera);
      consulta.current += 1;
    };
  }, [termo]);

  async function buscar(q: string) {
    const minha = ++consulta.current;
    setSituacao({ tipo: "buscando" });
    const resposta = await buscarPacientes(urlDaApi(), token, q);
    if (minha !== consulta.current) return;
    if (resposta.ok) {
      setSituacao({ tipo: "pronta", pacientes: resposta.corpo });
      return;
    }
    const mensagem = await tratarFalha(resposta);
    if (mensagem && minha === consulta.current) setSituacao({ tipo: "falha", mensagem });
  }

  return (
    <section className="cartao">
      <div className="campo">
        <label htmlFor="busca-paciente">Buscar paciente</label>
        <input
          id="busca-paciente"
          placeholder="Nome ou CPF"
          autoComplete="off"
          maxLength={200}
          autoFocus={focar}
          aria-describedby="dica-busca"
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
        />
        <p className="dica" id="dica-busca">
          Digite ao menos {MINIMO} caracteres.
        </p>
      </div>

      <p className="situacao" aria-live="polite">
        {anuncio(situacao)}
      </p>

      {situacao.tipo === "falha" ? (
        <button className="btn" type="button" onClick={() => void buscar(termo)}>
          Tentar novamente
        </button>
      ) : null}

      {situacao.tipo === "pronta" && situacao.pacientes.length > 0 ? (
        <ul className="lista-botoes">
          {situacao.pacientes.map((paciente) => (
            <li key={paciente.id}>
              <button type="button" onClick={() => aoFixar(paciente)}>
                {paciente.nome}
                <small>{formatarCpf(paciente.cpf)}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <button className="btn" type="button" onClick={() => setCadastrando(true)}>
        Cadastrar Novo Paciente
      </button>
      {cadastrando ? (
        <CadastroRapido
          token={token}
          aoFixar={aoFixar}
          aoFechar={() => setCadastrando(false)}
          tratarFalha={tratarFalha}
        />
      ) : null}
    </section>
  );
}

function anuncio(situacao: Situacao): string {
  if (situacao.tipo === "parada") return "";
  if (situacao.tipo === "buscando") return "Buscando…";
  if (situacao.tipo === "falha") return situacao.mensagem;
  const total = situacao.pacientes.length;
  if (total === 0) return "Nenhum paciente encontrado.";
  return total === 1 ? "1 paciente encontrado." : `${total} pacientes encontrados.`;
}
