"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  buscarPacientes,
  cadastrarPacienteRapido,
  type PacienteAgenda,
} from "@todasaude/api-client";
import { urlDaApi } from "../sessao";
import type { TratarFalha } from "./agenda";

export function CadastroRapido({
  token,
  aoFixar,
  aoFechar,
  tratarFalha,
}: {
  token: string;
  aoFixar: (paciente: PacienteAgenda) => void;
  aoFechar: () => void;
  tratarFalha: TratarFalha;
}) {
  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [nascimento, setNascimento] = useState("");
  const [telefone, setTelefone] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [existente, setExistente] = useState<PacienteAgenda | null>(null);
  const modal = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!modal.current?.open) modal.current?.showModal();
  }, []);

  function fixar(paciente: PacienteAgenda) {
    modal.current?.close();
    aoFixar(paciente);
  }

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    setExistente(null);
    setSalvando(true);
    const corpo = { nome, cpf, nascimento, telefone };
    const resposta = await cadastrarPacienteRapido(urlDaApi(), token, corpo);
    if (resposta.ok) {
      fixar(resposta.corpo);
      return;
    }
    const mensagem = await tratarFalha(resposta);
    if (!mensagem) return;
    setErro(mensagem);
    if (resposta.status === 409) setExistente(await acharPorCpf(cpf.replace(/\D/g, "")));
    setSalvando(false);
  }

  async function acharPorCpf(digitos: string): Promise<PacienteAgenda | null> {
    const resposta = await buscarPacientes(urlDaApi(), token, digitos);
    if (!resposta.ok) return null;
    return resposta.corpo.find((paciente) => paciente.cpf === digitos) ?? null;
  }

  return (
    <dialog
      ref={modal}
      aria-labelledby="titulo-cadastro"
      closedby={salvando ? "none" : "closerequest"}
      onCancel={(evento) => {
        if (salvando) evento.preventDefault();
      }}
      onClose={aoFechar}
    >
      <h2 id="titulo-cadastro">Cadastrar Novo Paciente</h2>
      <form className="formulario" autoComplete="off" noValidate onSubmit={aoEnviar}>
        <div className="campo">
          <label htmlFor="cadastro-nome">Nome</label>
          <input
            id="cadastro-nome"
            autoComplete="off"
            maxLength={200}
            readOnly={salvando}
            value={nome}
            onChange={(evento) => setNome(evento.target.value)}
          />
        </div>
        <div className="campo">
          <label htmlFor="cadastro-cpf">CPF</label>
          <input
            id="cadastro-cpf"
            autoComplete="off"
            inputMode="numeric"
            maxLength={14}
            readOnly={salvando}
            value={cpf}
            onChange={(evento) => {
              setCpf(evento.target.value);
              setExistente(null);
            }}
          />
        </div>
        <div className="campo">
          <label htmlFor="cadastro-nascimento">Data de nascimento</label>
          <input
            id="cadastro-nascimento"
            type="date"
            autoComplete="off"
            readOnly={salvando}
            value={nascimento}
            onChange={(evento) => setNascimento(evento.target.value)}
          />
        </div>
        <div className="campo">
          <label htmlFor="cadastro-telefone">Telefone</label>
          <input
            id="cadastro-telefone"
            type="tel"
            autoComplete="off"
            maxLength={20}
            readOnly={salvando}
            value={telefone}
            onChange={(evento) => setTelefone(evento.target.value)}
          />
        </div>
        {erro ? (
          <p className="erro" role="alert">
            {erro}
          </p>
        ) : null}
        {existente ? (
          <button className="btn" type="button" onClick={() => fixar(existente)}>
            Usar {existente.nome}
          </button>
        ) : null}
        <div className="acoes">
          <button className="btn primario" type="submit" disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </button>
          <button
            className="btn"
            type="button"
            disabled={salvando}
            onClick={() => modal.current?.close()}
          >
            Voltar
          </button>
        </div>
      </form>
    </dialog>
  );
}
