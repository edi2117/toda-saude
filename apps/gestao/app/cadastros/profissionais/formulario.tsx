"use client";

import { cloneElement, type ReactElement, useEffect, useRef, useState } from "react";
import type { CboItem, Cliente, CorpoProfissional } from "@todasaude/api-client";
import { campoDaMensagem, irAoCampo } from "./campo-erro";
import { enderecoViaCep } from "./cep";

export const UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT",
  "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO",
] as const;

export const corpoVazio: CorpoProfissional = {
  nome: "",
  email: "",
  cbo: "",
  numeroConselho: "",
  ufConselho: "",
  unidade: "",
  equipe: "",
  microarea: "",
  cpf: "",
  cns: "",
  nascimento: "",
  sexo: "",
  cor: "",
  etnia: "",
  naturalidade: "",
  nacionalidade: "",
  escolaridade: "",
  telefone: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  municipio: "",
  uf: "",
  cnes: "",
  cnpj: "",
  tipoVinculo: "",
  cargaHoraria: "",
};

const controle = {
  width: "100%",
  minHeight: 44,
  background: "#fff",
  border: "1px solid #cbd5e1",
  borderRadius: 10,
  padding: "10px 12px",
  boxSizing: "border-box" as const,
};

const botaoSecundario = {
  minHeight: 36,
  padding: "7px 12px",
  boxSizing: "border-box" as const,
  borderRadius: 10,
  border: "1px solid #cbd5e1",
  background: "#fff",
  fontSize: 14,
  fontWeight: 700,
  cursor: "pointer",
};

const sexoOpcoes = [
  ["feminino", "Feminino"],
  ["masculino", "Masculino"],
] as const;

const corOpcoes = [
  ["branca", "Branca"],
  ["preta", "Preta"],
  ["parda", "Parda"],
  ["amarela", "Amarela"],
  ["indigena", "Indígena"],
] as const;

const escolaridadeOpcoes = [
  ["fundamental_incompleto", "Fundamental incompleto"],
  ["fundamental_completo", "Fundamental completo"],
  ["medio_incompleto", "Médio incompleto"],
  ["medio_completo", "Médio completo"],
  ["superior_incompleto", "Superior incompleto"],
  ["superior_completo", "Superior completo"],
  ["especializacao", "Especialização"],
  ["mestrado", "Mestrado"],
  ["doutorado", "Doutorado"],
] as const;

const vinculoOpcoes = [
  ["autonomo", "Autônomo"],
  ["clt", "CLT"],
  ["socio", "Sócio/proprietário"],
  ["cooperado", "Cooperado"],
  ["estatutario", "Estatutário"],
  ["residente", "Residente"],
] as const;

export const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp"];
export const LIMITE_FOTO = 2_000_000;

export type FotoDoFormulario = {
  url: string | null;
  arquivo: File | null;
  aoEscolher: (arquivo: File | null) => void;
  aoRemover?: () => void;
  removendo?: boolean;
};

export function idadeDe(nascimento: string, hoje = new Date()): number | null {
  const lido = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nascimento);
  if (!lido) return null;
  const [ano, mes, dia] = [Number(lido[1]), Number(lido[2]), Number(lido[3])];
  let idade = hoje.getFullYear() - ano;
  if (hoje.getMonth() + 1 < mes || (hoje.getMonth() + 1 === mes && hoje.getDate() < dia)) idade -= 1;
  return idade >= 0 && idade < 130 ? idade : null;
}

export function FormularioProfissional({
  valor,
  cbos,
  situacao,
  erro,
  aoMudar,
  aoSalvar,
  textoSalvar,
  foto,
  clientes,
  clienteId,
  aoMudarCliente,
}: {
  valor: CorpoProfissional;
  cbos: CboItem[];
  situacao?: string;
  erro: string | null;
  aoMudar: (valor: CorpoProfissional) => void;
  aoSalvar: () => void;
  textoSalvar: string;
  foto: FotoDoFormulario;
  clientes?: Cliente[];
  clienteId?: string;
  aoMudarCliente?: (clienteId: string) => void;
}) {
  const [previa, setPrevia] = useState<string | null>(null);
  const [erroFoto, setErroFoto] = useState<string | null>(null);

  useEffect(() => {
    if (!foto.arquivo) {
      setPrevia(null);
      return;
    }
    const url = URL.createObjectURL(foto.arquivo);
    setPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [foto.arquivo]);

  function escolher(arquivo: File | null) {
    if (arquivo && !TIPOS_FOTO.includes(arquivo.type)) {
      setErroFoto("Use uma foto JPG, PNG ou WebP.");
      foto.aoEscolher(null);
      return;
    }
    if (arquivo && arquivo.size > LIMITE_FOTO) {
      setErroFoto("A foto aceita no máximo 2 MB.");
      foto.aoEscolher(null);
      return;
    }
    setErroFoto(null);
    foto.aoEscolher(arquivo);
  }

  const imagem = previa ?? foto.url;
  const idade = idadeDe(valor.nascimento);

  const atual = useRef(valor);
  atual.current = valor;

  function publicar(proximo: CorpoProfissional) {
    atual.current = proximo;
    aoMudar(proximo);
  }

  function texto(campo: keyof CorpoProfissional, recebido: string) {
    publicar({ ...atual.current, [campo]: recebido });
  }

  function carga(recebido: string) {
    publicar({
      ...atual.current,
      cargaHoraria: /^\d+$/.test(recebido) ? Number(recebido) : recebido,
    });
  }

  function aoCep(recebido: string) {
    const digitos = recebido.replace(/\D/g, "");
    texto("cep", recebido);
    if (digitos.length !== 8) return;
    void fetch(`https://viacep.com.br/ws/${digitos}/json/`)
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((json) => {
        const endereco = enderecoViaCep(json);
        if (!endereco) return;
        publicar({
          ...atual.current,
          cep: digitos,
          logradouro: endereco.logradouro,
          bairro: endereco.bairro,
          municipio: endereco.municipio,
          uf: endereco.uf,
        });
      })
      .catch(() => undefined);
  }

  return (
    <form
      className="ficha-pro"
      onSubmit={(evento) => {
        evento.preventDefault();
        aoSalvar();
      }}
      style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 16 }}
    >
      <style>{`
        .ficha-pro input:focus,
        .ficha-pro select:focus {
          outline: 3px solid #0369a1;
        }
        .ficha-pro .foto-escolher:focus-within {
          outline: 3px solid #0369a1;
        }
        .ficha-pro .perfil-pro {
          grid-template-columns: 128px 1fr;
        }
        @media (max-width: 640px) {
          .ficha-pro .perfil-pro {
            grid-template-columns: 1fr;
            justify-items: center;
          }
          .ficha-pro .perfil-pro-campos {
            width: 100%;
          }
        }
      `}</style>
      {clientes ? (
        <Campo rotulo="Cliente" campo="clienteId" cheio>
          <select
            id="clienteId"
            style={controle}
            value={clienteId ?? ""}
            onChange={(evento) => aoMudarCliente?.(evento.target.value)}
          >
            <option value="">Selecione</option>
            {clientes.map((cliente) => (
              <option key={cliente.id} value={cliente.id}>
                {cliente.nome}
              </option>
            ))}
          </select>
        </Campo>
      ) : null}
      <div
        className="perfil-pro"
        style={{
          gridColumn: "1 / -1",
          background: "#f0fdfa",
          border: "1px solid #e2e8f0",
          borderRadius: 10,
          padding: 16,
          margin: "0 0 8px",
          display: "grid",
          columnGap: 20,
          alignItems: "start",
        }}
      >
        <div style={{ display: "grid", justifyItems: "center", rowGap: 10, paddingTop: 14 }}>
          {imagem ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imagem}
              alt="Foto do profissional"
              width={112}
              height={112}
              style={{
                width: 112,
                height: 112,
                objectFit: "cover",
                borderRadius: "50%",
                border: "3px solid #fff",
                boxShadow: "0 0 0 1px #cbd5e1",
                background: "#e2e8f0",
              }}
            />
          ) : (
            <div
              aria-hidden="true"
              style={{
                width: 112,
                height: 112,
                borderRadius: "50%",
                border: "3px solid #fff",
                boxShadow: "0 0 0 1px #cbd5e1",
                background: "#ccfbf1",
                color: "#0f766e",
                display: "grid",
                placeItems: "center",
                fontSize: 40,
                fontWeight: 700,
              }}
            >
              {iniciais(valor.nome)}
            </div>
          )}
          <label
            className="foto-escolher"
            htmlFor="foto"
            style={{
              position: "relative",
              display: "inline-block",
              minHeight: 36,
              padding: "7px 12px",
              boxSizing: "border-box",
              borderRadius: 10,
              border: "1px solid #cbd5e1",
              background: "#fff",
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
              textAlign: "center",
            }}
          >
            {imagem ? "Trocar foto" : "Escolher foto"}
            <input
              id="foto"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(evento) => {
                escolher(evento.target.files?.[0] ?? null);
                evento.target.value = "";
              }}
              style={{ position: "absolute", width: 1, height: 1, opacity: 0, overflow: "hidden" }}
            />
          </label>
          {foto.arquivo ? (
            <button type="button" onClick={() => escolher(null)} style={botaoSecundario}>
              Descartar a escolha
            </button>
          ) : foto.url && foto.aoRemover ? (
            <button
              type="button"
              disabled={foto.removendo}
              onClick={() => {
                if (window.confirm("Remover a foto deste profissional?")) foto.aoRemover?.();
              }}
              style={{ ...botaoSecundario, color: "#9f1239", opacity: foto.removendo ? 0.6 : 1 }}
            >
              {foto.removendo ? "Removendo…" : "Remover foto"}
            </button>
          ) : null}
          <span style={{ fontSize: 12, color: "#334155", textAlign: "center" }}>JPG, PNG ou WebP, até 2 MB.</span>
          {erroFoto ? (
            <span role="alert" style={{ fontSize: 14, color: "#9f1239", textAlign: "center" }}>
              {erroFoto}
            </span>
          ) : null}
        </div>
        <div className="perfil-pro-campos" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 16 }}>
          <Campo rotulo="Nome" campo="nome" cheio>
            <input style={controle} value={valor.nome} onChange={(evento) => texto("nome", evento.target.value)} />
          </Campo>
          <Campo rotulo="Data de nascimento" campo="nascimento">
            <input
              style={controle}
              type="date"
              value={valor.nascimento}
              onChange={(evento) => texto("nascimento", evento.target.value)}
            />
          </Campo>
          <Campo rotulo="Idade" campo="idade">
            <input
              style={{ ...controle, background: "#f1f5f9" }}
              value={idade === null ? "" : `${idade} ${idade === 1 ? "ano" : "anos"}`}
              readOnly
              tabIndex={-1}
            />
          </Campo>
          <Campo rotulo="Sexo" campo="sexo">
            <Selecao valor={valor.sexo} aoMudar={(recebido) => texto("sexo", recebido)} opcoes={sexoOpcoes} />
          </Campo>
          <Campo rotulo="Cor" campo="cor">
            <Selecao valor={valor.cor} aoMudar={(recebido) => texto("cor", recebido)} opcoes={corOpcoes} />
          </Campo>
        </div>
      </div>
      <Campo rotulo="CBO clínico" campo="cbo" cheio>
        <select style={controle} value={valor.cbo} onChange={(evento) => texto("cbo", evento.target.value)}>
          <option value="">Selecione</option>
          {cbos.map((cbo) => (
            <option key={cbo.codigo} value={cbo.codigo}>
              {cbo.codigo} — {cbo.descricao}
            </option>
          ))}
        </select>
      </Campo>
      <Campo rotulo="Número do conselho" campo="numeroConselho">
        <input
          style={controle}
          value={valor.numeroConselho}
          onChange={(evento) => texto("numeroConselho", evento.target.value)}
        />
      </Campo>
      <Campo rotulo="UF do conselho" campo="ufConselho">
        <Selecao valor={valor.ufConselho} aoMudar={(recebido) => texto("ufConselho", recebido)} opcoes={UFS.map((uf) => [uf, uf])} />
      </Campo>
      <Campo rotulo="Unidade" campo="unidade" cheio>
        <input style={controle} value={valor.unidade} onChange={(evento) => texto("unidade", evento.target.value)} />
      </Campo>
      <Campo rotulo="Equipe" campo="equipe">
        <input style={controle} value={valor.equipe} onChange={(evento) => texto("equipe", evento.target.value)} />
      </Campo>
      <Campo rotulo="Microárea" campo="microarea">
        <input style={controle} value={valor.microarea} onChange={(evento) => texto("microarea", evento.target.value)} />
      </Campo>
      <Titulo>Identificação</Titulo>
      <Campo rotulo="CPF" campo="cpf">
        <input style={controle} value={valor.cpf} onChange={(evento) => texto("cpf", evento.target.value)} />
      </Campo>
      <Campo rotulo="CNS" campo="cns">
        <input style={controle} value={valor.cns} onChange={(evento) => texto("cns", evento.target.value)} />
      </Campo>
      <Campo rotulo="Etnia" campo="etnia">
        <input style={controle} value={valor.etnia} onChange={(evento) => texto("etnia", evento.target.value)} />
      </Campo>
      <Campo rotulo="Naturalidade" campo="naturalidade">
        <input
          style={controle}
          value={valor.naturalidade}
          onChange={(evento) => texto("naturalidade", evento.target.value)}
        />
      </Campo>
      <Campo rotulo="Nacionalidade" campo="nacionalidade">
        <input
          style={controle}
          value={valor.nacionalidade}
          onChange={(evento) => texto("nacionalidade", evento.target.value)}
        />
      </Campo>
      <Campo rotulo="Escolaridade" campo="escolaridade" cheio>
        <Selecao
          valor={valor.escolaridade}
          aoMudar={(recebido) => texto("escolaridade", recebido)}
          opcoes={escolaridadeOpcoes}
        />
      </Campo>
      <Titulo>Contato e endereço</Titulo>
      <Campo rotulo="E-mail" campo="email" cheio>
        <input style={controle} value={valor.email} onChange={(evento) => texto("email", evento.target.value)} />
      </Campo>
      <Campo rotulo="Telefone" campo="telefone">
        <input style={controle} value={valor.telefone} onChange={(evento) => texto("telefone", evento.target.value)} />
      </Campo>
      <Campo rotulo="CEP" campo="cep">
        <input style={controle} value={valor.cep} inputMode="numeric" onChange={(evento) => aoCep(evento.target.value)} />
      </Campo>
      <Campo rotulo="Logradouro" campo="logradouro" cheio>
        <input
          style={controle}
          value={valor.logradouro}
          onChange={(evento) => texto("logradouro", evento.target.value)}
        />
      </Campo>
      <Campo rotulo="Número" campo="numero">
        <input style={controle} value={valor.numero} onChange={(evento) => texto("numero", evento.target.value)} />
      </Campo>
      <Campo rotulo="Complemento" campo="complemento">
        <input
          style={controle}
          value={valor.complemento}
          onChange={(evento) => texto("complemento", evento.target.value)}
        />
      </Campo>
      <Campo rotulo="Bairro" campo="bairro">
        <input style={controle} value={valor.bairro} onChange={(evento) => texto("bairro", evento.target.value)} />
      </Campo>
      <Campo rotulo="Município" campo="municipio">
        <input style={controle} value={valor.municipio} onChange={(evento) => texto("municipio", evento.target.value)} />
      </Campo>
      <Campo rotulo="UF" campo="uf">
        <Selecao valor={valor.uf} aoMudar={(recebido) => texto("uf", recebido)} opcoes={UFS.map((uf) => [uf, uf])} />
      </Campo>
      <Titulo>Vínculo</Titulo>
      <Campo rotulo="CNES" campo="cnes">
        <input style={controle} value={valor.cnes} onChange={(evento) => texto("cnes", evento.target.value)} />
      </Campo>
      <Campo rotulo="CNPJ" campo="cnpj">
        <input style={controle} value={valor.cnpj} onChange={(evento) => texto("cnpj", evento.target.value)} />
      </Campo>
      <Campo rotulo="Tipo de vínculo" campo="tipoVinculo">
        <Selecao
          valor={valor.tipoVinculo}
          aoMudar={(recebido) => texto("tipoVinculo", recebido)}
          opcoes={vinculoOpcoes}
        />
      </Campo>
      <Campo rotulo="Carga horária semanal" campo="cargaHoraria">
        <input
          style={controle}
          inputMode="numeric"
          value={String(valor.cargaHoraria)}
          onChange={(evento) => carga(evento.target.value)}
        />
      </Campo>
      {situacao !== undefined ? (
        <Campo rotulo="Situação" campo="situacao">
          <input style={{ ...controle, background: "#f1f5f9" }} value={rotuloSituacao(situacao)} readOnly />
        </Campo>
      ) : null}
      {erro ? (
        <p style={{ gridColumn: "1 / -1", margin: "14px 0 0" }}>
          {campoDaMensagem(erro) ? (
            <button
              type="button"
              onClick={() => irAoCampo(erro)}
              style={{
                padding: 0,
                border: 0,
                background: "none",
                font: "inherit",
                fontSize: 14,
                color: "#9f1239",
                textAlign: "left",
                cursor: "pointer",
                textDecoration: "underline",
              }}
            >
              {erro}
            </button>
          ) : (
            <span style={{ fontSize: 14, color: "#9f1239" }}>{erro}</span>
          )}
        </p>
      ) : null}
      <p style={{ gridColumn: "1 / -1", margin: "18px 0 0" }}>
        <button className="btn primary" type="submit">{textoSalvar}</button>
      </p>
    </form>
  );
}

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0]![0]!;
  const ultima = partes.length > 1 ? partes[partes.length - 1]![0]! : "";
  return (primeira + ultima).toUpperCase();
}

function Selecao({
  id,
  valor,
  aoMudar,
  opcoes,
}: {
  id?: string;
  valor: string;
  aoMudar: (valor: string) => void;
  opcoes: readonly (readonly [string, string])[];
}) {
  return (
    <select id={id} style={controle} value={valor} onChange={(evento) => aoMudar(evento.target.value)}>
      <option value="">Selecione</option>
      {opcoes.map(([slug, rotulo]) => (
        <option key={slug} value={slug}>
          {rotulo}
        </option>
      ))}
    </select>
  );
}

function Titulo({ children }: { children: string }) {
  return (
    <p
      style={{
        gridColumn: "1 / -1",
        margin: "22px 0 0",
        fontSize: 12,
        fontWeight: 750,
        textTransform: "uppercase",
        letterSpacing: "0.06em",
        color: "#0f766e",
      }}
    >
      {children}
    </p>
  );
}

function Campo({
  rotulo,
  campo,
  cheio,
  children,
}: {
  rotulo: string;
  campo: string;
  cheio?: boolean;
  children: ReactElement<{ id?: string }>;
}) {
  return (
    <label htmlFor={campo} style={{ display: "block", gridColumn: cheio ? "1 / -1" : undefined, scrollMarginTop: 24 }}>
      <span style={{ display: "block", fontSize: 16, fontWeight: 700, margin: "14px 0 6px" }}>{rotulo}</span>
      {cloneElement(children, { id: campo })}
    </label>
  );
}

export function rotuloSituacao(situacao: string) {
  if (situacao === "convite_pendente") return "Convite pendente";
  if (situacao === "ativo") return "Ativo";
  if (situacao === "bloqueado") return "Bloqueado";
  return situacao;
}
