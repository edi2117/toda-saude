"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  agendarConsulta,
  reagendarConsulta,
  type Agendamento,
  type PacienteAgenda,
  type ProfissionalAgenda,
} from "@todasaude/api-client";
import { urlDaApi } from "../sessao";
import type { TratarFalha } from "./agenda";
import { formatarMomento } from "./eventos";

export const SEM_CONFIRMACAO =
  "Não foi possível confirmar. Confira a agenda antes de tentar de novo.";

export function ModalConfirmacao({
  token,
  paciente,
  profissional,
  inicio,
  reagendando,
  aoGravar,
  aoRecarregar,
  aoFechar,
  tratarFalha,
}: {
  token: string;
  paciente: PacienteAgenda;
  profissional: ProfissionalAgenda;
  inicio: string;
  reagendando: Agendamento | null;
  aoGravar: () => void;
  aoRecarregar: () => void;
  aoFechar: () => void;
  tratarFalha: TratarFalha;
}) {
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState("");
  const [conflito, setConflito] = useState(false);
  const principal = useRef<HTMLButtonElement>(null);

  // desabilitado durante a gravação, o botão perdeu o foco
  useEffect(() => {
    if (erro && !gravando) principal.current?.focus();
  }, [erro, gravando]);

  async function confirmar() {
    setErro("");
    setGravando(true);
    const resposta = reagendando
      ? await reagendarConsulta(urlDaApi(), token, reagendando.id, inicio)
      : await agendarConsulta(urlDaApi(), token, {
          profissionalId: profissional.id,
          pacienteId: paciente.id,
          inicio,
        });
    if (resposta.ok) {
      aoGravar();
      return;
    }
    if (podeTerGravado(resposta.status)) {
      aoRecarregar();
      setErro(SEM_CONFIRMACAO);
    } else {
      const mensagem = await tratarFalha(resposta);
      if (!mensagem) return;
      setErro(mensagem);
      setConflito(resposta.status === 409);
    }
    setGravando(false);
  }

  function fechar() {
    if (conflito) aoRecarregar();
    aoFechar();
  }

  return (
    <Modal
      titulo={reagendando ? "Confirmar reagendamento" : "Confirmar agendamento"}
      travado={gravando}
      aoFechar={fechar}
    >
      <dl className="dados">
        <dt>Paciente</dt>
        <dd>{reagendando ? reagendando.paciente.nome : paciente.nome}</dd>
        <dt>Profissional</dt>
        <dd>{profissional.nome}</dd>
        <dt>Especialidade</dt>
        <dd>{profissional.especialidade}</dd>
        {reagendando ? (
          <>
            <dt>De</dt>
            <dd>{formatarMomento(reagendando.inicio)}</dd>
            <dt>Para</dt>
            <dd>{formatarMomento(inicio)}</dd>
          </>
        ) : (
          <>
            <dt>Data e hora</dt>
            <dd>{formatarMomento(inicio)}</dd>
          </>
        )}
      </dl>
      {erro ? (
        <p className="erro" role="alert">
          {erro}
        </p>
      ) : null}
      <div className="acoes">
        {conflito ? (
          <button ref={principal} className="btn primario" type="button" onClick={fechar}>
            Escolher outro horário
          </button>
        ) : (
          <button
            ref={principal}
            className="btn primario"
            type="button"
            disabled={gravando}
            onClick={() => void confirmar()}
          >
            {rotulo(gravando, reagendando !== null)}
          </button>
        )}
        <button className="btn" type="button" disabled={gravando} onClick={fechar}>
          Voltar
        </button>
      </div>
    </Modal>
  );
}

function rotulo(gravando: boolean, reagendamento: boolean): string {
  if (reagendamento) return gravando ? "Reagendando…" : "Confirmar reagendamento";
  return gravando ? "Agendando…" : "Confirmar agendamento";
}

/** Sem resposta, com resposta cortada ou com erro do servidor, não dá para saber se gravou. */
export function podeTerGravado(status: number): boolean {
  return status < 400 || status >= 500;
}

export function Modal({
  titulo,
  travado,
  aoFechar,
  children,
}: {
  titulo: string;
  travado: boolean;
  aoFechar: () => void;
  children: ReactNode;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const cabeca = useRef<HTMLHeadingElement>(null);

  // `close()` antes de o modal sair do documento: é ele que devolve o foco a quem abriu
  useLayoutEffect(() => {
    const aberto = modal.current;
    aberto?.showModal();
    return () => aberto?.close();
  }, []);

  // no título, e não no botão: o Enter que abriu, se repetir, não pode confirmar
  useLayoutEffect(() => cabeca.current?.focus(), [titulo]);

  return (
    <dialog
      ref={modal}
      aria-labelledby="titulo-modal"
      closedby={travado ? "none" : "closerequest"}
      onCancel={(evento) => {
        if (travado) evento.preventDefault();
      }}
      onClose={() => {
        if (modal.current && !modal.current.open) aoFechar();
      }}
    >
      <h2 id="titulo-modal" ref={cabeca} tabIndex={-1}>
        {titulo}
      </h2>
      {children}
    </dialog>
  );
}
