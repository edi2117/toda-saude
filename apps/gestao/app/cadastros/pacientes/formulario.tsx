"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Cliente, CorpoPacienteCliente, Unidade } from "@todasaude/api-client";
import { Button } from "@/components/ui/button";
import { CardContent, CardFooter } from "@/components/ui/card";
import { enderecoViaCep } from "../profissionais/cep";
import { calcularIdade, TIPOS_SANGUINEOS, UFS_BR } from "./formato";

/** Limite de foto do paciente (5 MB) — distinto do profissional (2 MB). */
export const LIMITE_FOTO_PACIENTE = 5_000_000;
export const TIPOS_FOTO_PACIENTE = ["image/jpeg", "image/png", "image/webp"] as const;

export const CLASSE_CAMPO =
  "h-11 w-full rounded-lg border border-border bg-background px-3.5 text-sm text-foreground shadow-2xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

export type ValoresPaciente = {
  nome: string;
  nascimento: string;
  cpf: string;
  telefone: string;
  email: string;
  nomeMae: string;
  sexo: string;
  tipoSanguineo: string;
  cns: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  municipio: string;
  uf: string;
  unidadeId: string;
  criarAcesso: boolean;
};

export const valoresVazios: ValoresPaciente = {
  nome: "",
  nascimento: "",
  cpf: "",
  telefone: "",
  email: "",
  nomeMae: "",
  sexo: "",
  tipoSanguineo: "",
  cns: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  municipio: "",
  uf: "",
  unidadeId: "",
  criarAcesso: false,
};

export type FotoDoFormulario = {
  url: string | null;
  arquivo: File | null;
  aoEscolher: (arquivo: File | null) => void;
  aoRemover?: () => void;
  removendo?: boolean;
};

export function corpoDaApi(valor: ValoresPaciente, opcoes?: { incluirCriarAcesso?: boolean }): CorpoPacienteCliente {
  const corpo: CorpoPacienteCliente = {
    nome: valor.nome.trim(),
    nascimento: valor.nascimento,
    cpf: valor.cpf,
    telefone: valor.telefone,
    email: valor.email.trim(),
    logradouro: valor.logradouro.trim(),
    numero: valor.numero.trim(),
    bairro: valor.bairro.trim(),
    municipio: valor.municipio.trim(),
  };
  if (valor.nomeMae.trim()) corpo.nomeMae = valor.nomeMae.trim();
  else corpo.nomeMae = null;
  if (valor.sexo) corpo.sexo = valor.sexo;
  else corpo.sexo = null;
  if (valor.tipoSanguineo) corpo.tipoSanguineo = valor.tipoSanguineo;
  else corpo.tipoSanguineo = null;
  if (valor.cns.trim()) corpo.cns = valor.cns.trim();
  else corpo.cns = null;
  if (valor.cep.trim()) corpo.cep = valor.cep.trim();
  else corpo.cep = null;
  if (valor.complemento.trim()) corpo.complemento = valor.complemento.trim();
  else corpo.complemento = null;
  if (valor.uf) corpo.uf = valor.uf;
  else corpo.uf = null;
  if (valor.unidadeId) corpo.unidadeId = valor.unidadeId;
  else corpo.unidadeId = null;
  if (opcoes?.incluirCriarAcesso) corpo.criarAcesso = valor.criarAcesso;
  return corpo;
}

export function FormularioPaciente({
  valor,
  unidades,
  erro,
  aoMudar,
  aoSalvar,
  textoSalvar,
  gravando,
  foto,
  mostrarCriarAcesso,
  cancelarHref,
  clientes,
  clienteId,
  aoMudarCliente,
}: {
  valor: ValoresPaciente;
  unidades: Unidade[];
  erro: string | null;
  aoMudar: (valor: ValoresPaciente) => void;
  aoSalvar: () => void;
  textoSalvar: string;
  gravando?: boolean;
  foto: FotoDoFormulario;
  mostrarCriarAcesso?: boolean;
  cancelarHref: string;
  clientes?: Cliente[];
  clienteId?: string;
  aoMudarCliente?: (clienteId: string) => void;
}) {
  const [previa, setPrevia] = useState<string | null>(null);
  const [erroFoto, setErroFoto] = useState<string | null>(null);
  const atual = useRef(valor);
  atual.current = valor;

  useEffect(() => {
    if (!foto.arquivo) {
      setPrevia(null);
      return;
    }
    const url = URL.createObjectURL(foto.arquivo);
    setPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [foto.arquivo]);

  function publicar(proximo: ValoresPaciente) {
    atual.current = proximo;
    aoMudar(proximo);
  }

  function escolher(arquivo: File | null) {
    if (arquivo && !TIPOS_FOTO_PACIENTE.includes(arquivo.type as (typeof TIPOS_FOTO_PACIENTE)[number])) {
      setErroFoto("Use uma foto JPG, PNG ou WebP.");
      foto.aoEscolher(null);
      return;
    }
    if (arquivo && arquivo.size > LIMITE_FOTO_PACIENTE) {
      setErroFoto("A foto aceita no máximo 5 MB.");
      foto.aoEscolher(null);
      return;
    }
    setErroFoto(null);
    foto.aoEscolher(arquivo);
  }

  function texto(campo: keyof ValoresPaciente, recebido: string | boolean) {
    publicar({ ...atual.current, [campo]: recebido });
  }

  function aoCep(recebido: string) {
    const digitos = recebido.replace(/\D/g, "");
    publicar({ ...atual.current, cep: recebido });
    if (digitos.length !== 8) return;
    void fetch(`https://viacep.com.br/ws/${digitos}/json/`)
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((json) => {
        const endereco = enderecoViaCep(json);
        if (!endereco) return;
        const base = atual.current;
        publicar({
          ...base,
          cep: digitos,
          logradouro: endereco.logradouro || base.logradouro,
          bairro: endereco.bairro || base.bairro,
          municipio: endereco.municipio || base.municipio,
          uf: endereco.uf || base.uf,
        });
      })
      .catch(() => undefined);
  }

  const imagem = previa ?? foto.url;
  const idade = calcularIdade(valor.nascimento);

  return (
    <form
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault();
        aoSalvar();
      }}
    >
      <CardContent className="grid grid-cols-1 gap-x-6 gap-y-5 pt-6 md:grid-cols-2">
        <Campo rotulo="Foto do paciente" opcional cheio>
          <div className="flex flex-col gap-3 rounded-lg border border-dashed border-border bg-muted/20 p-4 sm:flex-row sm:items-center">
            {imagem ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imagem}
                alt="Pré-visualização da foto"
                className="h-20 w-20 shrink-0 rounded-full border border-border object-cover shadow-2xs"
              />
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-border bg-muted/50 text-xs font-medium text-muted-foreground">
                Sem foto
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <label className="inline-flex cursor-pointer items-center">
                <span className="sr-only">{imagem ? "Trocar foto" : "Escolher foto"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="block w-full text-sm text-foreground file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground hover:file:bg-accent"
                  onChange={(evento) => {
                    escolher(evento.target.files?.[0] ?? null);
                    evento.target.value = "";
                  }}
                />
              </label>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span>JPEG, PNG ou WebP, até 5 MB.</span>
                {foto.arquivo ? (
                  <button
                    type="button"
                    onClick={() => escolher(null)}
                    className="font-medium text-destructive hover:underline"
                  >
                    Descartar a escolha
                  </button>
                ) : foto.url && foto.aoRemover ? (
                  <button
                    type="button"
                    disabled={foto.removendo}
                    onClick={() => {
                      if (window.confirm("Remover a foto deste paciente?")) foto.aoRemover?.();
                    }}
                    className="font-medium text-destructive hover:underline disabled:opacity-60"
                  >
                    {foto.removendo ? "Removendo…" : "Remover foto"}
                  </button>
                ) : null}
              </div>
              {erroFoto ? (
                <span role="alert" className="text-sm text-destructive">
                  {erroFoto}
                </span>
              ) : null}
            </div>
          </div>
        </Campo>

        {clientes ? (
          <Campo rotulo="Cliente" obrigatorio cheio>
            <select
              className={CLASSE_CAMPO}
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

        <Campo rotulo="Nome completo" obrigatorio cheio>
          <input
            className={CLASSE_CAMPO}
            maxLength={160}
            placeholder="Ex.: Maria Aparecida dos Santos"
            value={valor.nome}
            onChange={(evento) => texto("nome", evento.target.value)}
          />
        </Campo>

        <Campo rotulo="CPF" obrigatorio>
          <input
            className={CLASSE_CAMPO}
            maxLength={14}
            placeholder="000.000.000-00"
            value={valor.cpf}
            onChange={(evento) => texto("cpf", evento.target.value)}
          />
        </Campo>

        <Campo rotulo="Data de nascimento" obrigatorio>
          <input
            type="date"
            className={CLASSE_CAMPO}
            value={valor.nascimento}
            onChange={(evento) => texto("nascimento", evento.target.value)}
          />
        </Campo>

        <Campo rotulo="Idade" opcional>
          <input
            className={`${CLASSE_CAMPO} bg-muted/40`}
            value={idade === null ? "" : `${idade} ${idade === 1 ? "ano" : "anos"}`}
            readOnly
            tabIndex={-1}
          />
        </Campo>

        <Campo rotulo="Sexo" opcional>
          <select className={CLASSE_CAMPO} value={valor.sexo} onChange={(evento) => texto("sexo", evento.target.value)}>
            <option value="">Não informado</option>
            <option value="feminino">Feminino</option>
            <option value="masculino">Masculino</option>
            <option value="outro">Outro</option>
          </select>
        </Campo>

        <Campo rotulo="Tipo sanguíneo" opcional>
          <select
            className={CLASSE_CAMPO}
            value={valor.tipoSanguineo}
            onChange={(evento) => texto("tipoSanguineo", evento.target.value)}
          >
            <option value="">Não informado</option>
            {TIPOS_SANGUINEOS.map((tipo) => (
              <option key={tipo} value={tipo}>
                {tipo}
              </option>
            ))}
          </select>
        </Campo>

        <Campo rotulo="Cartão Nacional de Saúde (CNS)" opcional>
          <input
            className={CLASSE_CAMPO}
            maxLength={18}
            placeholder="15 dígitos"
            value={valor.cns}
            onChange={(evento) => texto("cns", evento.target.value)}
          />
        </Campo>

        <Campo rotulo="Unidade de referência" opcional>
          <select
            className={CLASSE_CAMPO}
            value={valor.unidadeId}
            onChange={(evento) => texto("unidadeId", evento.target.value)}
          >
            <option value="">Sem unidade vinculada</option>
            {unidades.map((unidade) => (
              <option key={unidade.id} value={unidade.id}>
                {unidade.nome}
              </option>
            ))}
          </select>
        </Campo>

        <Campo rotulo="Telefone / Celular" obrigatorio>
          <input
            className={CLASSE_CAMPO}
            maxLength={20}
            placeholder="(11) 98765-4321"
            value={valor.telefone}
            onChange={(evento) => texto("telefone", evento.target.value)}
          />
        </Campo>

        <Campo rotulo="E-mail" obrigatorio>
          <input
            type="email"
            className={CLASSE_CAMPO}
            maxLength={160}
            placeholder="paciente@exemplo.com.br"
            value={valor.email}
            onChange={(evento) => texto("email", evento.target.value)}
          />
        </Campo>

        <Campo rotulo="Nome da mãe" opcional cheio>
          <input
            className={CLASSE_CAMPO}
            maxLength={160}
            placeholder="Nome completo da mãe"
            value={valor.nomeMae}
            onChange={(evento) => texto("nomeMae", evento.target.value)}
          />
        </Campo>

        <div className="border-t border-border/70 pt-2 md:col-span-2">
          <h2 className="text-base font-semibold text-foreground">Endereço residencial</h2>
        </div>

        <Campo rotulo="CEP" opcional>
          <input
            className={CLASSE_CAMPO}
            maxLength={9}
            inputMode="numeric"
            placeholder="00000-000"
            value={valor.cep}
            onChange={(evento) => aoCep(evento.target.value)}
          />
        </Campo>

        <Campo rotulo="UF" opcional>
          <select className={CLASSE_CAMPO} value={valor.uf} onChange={(evento) => texto("uf", evento.target.value)}>
            <option value="">Selecione</option>
            {UFS_BR.map((sigla) => (
              <option key={sigla} value={sigla}>
                {sigla}
              </option>
            ))}
          </select>
        </Campo>

        <Campo rotulo="Logradouro" obrigatorio>
          <input
            className={CLASSE_CAMPO}
            maxLength={160}
            placeholder="Rua, Avenida, Travessa…"
            value={valor.logradouro}
            onChange={(evento) => texto("logradouro", evento.target.value)}
          />
        </Campo>

        <Campo rotulo="Número" obrigatorio>
          <input
            className={CLASSE_CAMPO}
            maxLength={30}
            placeholder="Ex.: 120 ou S/N"
            value={valor.numero}
            onChange={(evento) => texto("numero", evento.target.value)}
          />
        </Campo>

        <Campo rotulo="Complemento" opcional>
          <input
            className={CLASSE_CAMPO}
            maxLength={120}
            placeholder="Apto, bloco, casa…"
            value={valor.complemento}
            onChange={(evento) => texto("complemento", evento.target.value)}
          />
        </Campo>

        <Campo rotulo="Bairro" obrigatorio>
          <input
            className={CLASSE_CAMPO}
            maxLength={120}
            value={valor.bairro}
            onChange={(evento) => texto("bairro", evento.target.value)}
          />
        </Campo>

        <Campo rotulo="Município" obrigatorio cheio>
          <input
            className={CLASSE_CAMPO}
            maxLength={120}
            value={valor.municipio}
            onChange={(evento) => texto("municipio", evento.target.value)}
          />
        </Campo>

        {mostrarCriarAcesso ? (
          <div className="rounded-lg border border-border/70 bg-muted/15 p-4 md:col-span-2">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 rounded border-border"
                checked={valor.criarAcesso}
                onChange={(evento) => texto("criarAcesso", evento.target.checked)}
              />
              <span>
                <span className="block text-sm font-medium text-foreground">Criar acesso ao App do Paciente</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Gera conta de cidadão e uma senha temporária exibida uma única vez após salvar.
                </span>
              </span>
            </label>
          </div>
        ) : null}

        {erro ? (
          <p className="text-sm text-destructive md:col-span-2" role="alert">
            {erro}
          </p>
        ) : null}
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-end gap-3 border-t border-border/70 bg-muted/15 py-4">
        <Button asChild variant="outline" size="lg">
          <Link
            href={cancelarHref}
            aria-disabled={gravando || undefined}
            tabIndex={gravando ? -1 : undefined}
            className={gravando ? "pointer-events-none opacity-50" : undefined}
          >
            Cancelar
          </Link>
        </Button>
        <Button type="submit" size="lg" disabled={gravando}>
          {gravando ? "Salvando…" : textoSalvar}
        </Button>
      </CardFooter>
    </form>
  );
}

function Campo({
  rotulo,
  obrigatorio,
  opcional,
  cheio,
  children,
}: {
  rotulo: string;
  obrigatorio?: boolean;
  opcional?: boolean;
  cheio?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`flex flex-col gap-1.5 ${cheio ? "md:col-span-2" : ""}`}>
      <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        {rotulo}
        {obrigatorio ? (
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
        ) : null}
        {opcional ? <span className="text-xs font-normal text-muted-foreground">(opcional)</span> : null}
      </span>
      {children}
    </label>
  );
}
