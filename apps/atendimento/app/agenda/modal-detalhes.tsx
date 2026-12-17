"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { cancelarConsulta, type Agendamento } from "@todasaude/api-client";
import { urlDaApi } from "../sessao";
import type { TratarFalha } from "./agenda";
import { formatarMomento } from "./eventos";
import { Modal, podeTerGravado, SEM_CONFIRMACAO } from "./modal-confirmacao";

const MOTIVO_MINIMO = 3;
const MOTIVO_MAXIMO = 500;

export function ModalDetalhes({
  token,
  consulta,
  futura,
  agendavel,
  aoReagendar,
  aoCancelar,
  aoRecarregar,
  aoFechar,
  tratarFalha,
}: {
  token: string;
  consulta: Agendamento;
  futura: boolean;
  agendavel: boolean;
  aoReagendar: () => void;
  aoCancelar: () => void;
  aoRecarregar: () => void;
  aoFechar: () => void;
  tratarFalha: TratarFalha;
}) {
  const [cancelando, setCancelando] = useState(false);
  const [gravando, setGravando] = useState(false);

  return (
    <Modal
      titulo={cancelando ? "Cancelar consulta" : "Detalhes da consulta"}
      travado={gravando}
      aoFechar={aoFechar}
    >
      <dl className="dados">
        <dt>Paciente</dt>
        <dd>{consulta.paciente.nome}</dd>
        <dt>Profissional</dt>
        <dd>{consulta.profissional.nome}</dd>
        <dt>Especialidade</dt>
        <dd>{consulta.profissional.especialidade}</dd>
        <dt>Data e hora</dt>
        <dd>{formatarMomento(consulta.inicio)}</dd>
      </dl>
      {cancelando ? (
        <Cancelamento
          token={token}
          consulta={consulta}
          gravando={gravando}
          aoMudarGravacao={setGravando}
          aoCancelar={aoCancelar}
          aoRecarregar={aoRecarregar}
          aoVoltar={() => setCancelando(false)}
          tratarFalha={tratarFalha}
        />
      ) : (
        <div className="acoes">
          {futura && agendavel ? (
            <button className="btn primario" type="button" onClick={aoReagendar}>
              Reagendar
            </button>
          ) : null}
          {futura ? (
            <button className="btn" type="button" onClick={() => setCancelando(true)}>
              Cancelar consulta
            </button>
          ) : null}
          <button className="btn" type="button" onClick={aoFechar}>
            Voltar
          </button>
        </div>
      )}
    </Modal>
  );
}

function Cancelamento({
  token,
  consulta,
  gravando,
  aoMudarGravacao,
  aoCancelar,
  aoRecarregar,
  aoVoltar,
  tratarFalha,
}: {
  token: string;
  consulta: Agendamento;
  gravando: boolean;
  aoMudarGravacao: (gravando: boolean) => void;
  aoCancelar: () => void;
  aoRecarregar: () => void;
  aoVoltar: () => void;
  tratarFalha: TratarFalha;
}) {
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const campo = useRef<HTMLTextAreaElement>(null);

  useEffect(() => campo.current?.focus(), []);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    aoMudarGravacao(true);
    const resposta = await cancelarConsulta(urlDaApi(), token, consulta.id, motivo.trim());
    if (resposta.ok) {
      aoCancelar();
      return;
    }
    const incerto = podeTerGravado(resposta.status);
    const mensagem = incerto ? SEM_CONFIRMACAO : await tratarFalha(resposta);
    if (!mensagem) return;
    if (incerto || resposta.status === 409) aoRecarregar();
    setErro(mensagem);
    aoMudarGravacao(false);
    campo.current?.focus();
  }

  return (
    <form className="formulario" autoComplete="off" onSubmit={aoEnviar}>
      <div className="campo">
        <label htmlFor="motivo-cancelamento">Motivo do cancelamento</label>
        <textarea
          id="motivo-cancelamento"
          ref={campo}
          required
          autoComplete="off"
          maxLength={MOTIVO_MAXIMO}
          readOnly={gravando}
          aria-describedby="dica-motivo"
          value={motivo}
          onChange={(evento) => setMotivo(evento.target.value)}
        />
        <p className="dica" id="dica-motivo">
          Não escreva informação de saúde.
        </p>
      </div>
      {erro ? (
        <p className="erro" role="alert">
          {erro}
        </p>
      ) : null}
      <div className="acoes">
        <button
          className="btn perigo"
          type="submit"
          disabled={gravando || motivo.trim().length < MOTIVO_MINIMO}
        >
          {gravando ? "Cancelando…" : "Confirmar cancelamento"}
        </button>
        <button className="btn" type="button" disabled={gravando} onClick={aoVoltar}>
          Voltar
        </button>
      </div>
    </form>
  );
}
