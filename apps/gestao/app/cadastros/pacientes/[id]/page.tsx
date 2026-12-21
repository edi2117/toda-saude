"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  atualizarPaciente,
  baixarFotoPaciente,
  emitirSenhaTemporariaPaciente,
  enviarFotoPaciente,
  listarUnidades,
  obterPaciente,
  obterProntuarioPaciente,
  removerFotoPaciente,
  salvarConvenioPaciente,
  semearProntuarioPaciente,
  type Paciente,
  type ProntuarioPaciente,
  type Unidade,
} from "@todasaude/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { mostrarAviso } from "../../../aviso";
import { esquecerToken } from "../../profissionais/sessao";
import { urlDaApiPublica, useSessao } from "../../profissionais/acesso";
import { unidadesDoCliente } from "@/lib/cliente-cadastro";
import {
  calcularIdade,
  formatarCpf,
  formatarDataBr,
  formatarTelefone,
  PLANOS_SUGERIDOS,
} from "../formato";
import {
  CLASSE_CAMPO,
  corpoDaApi,
  FormularioPaciente,
  valoresVazios,
  type ValoresPaciente,
} from "../formulario";

function valoresDoPaciente(p: Paciente): ValoresPaciente {
  return {
    nome: p.nome,
    nascimento: p.nascimento.slice(0, 10),
    cpf: formatarCpf(p.cpf) === "—" ? p.cpf : formatarCpf(p.cpf),
    telefone: formatarTelefone(p.telefone) === "—" ? p.telefone : formatarTelefone(p.telefone),
    email: p.email,
    nomeMae: p.nomeMae ?? "",
    sexo: p.sexo ?? "",
    tipoSanguineo: p.tipoSanguineo ?? "",
    cns: p.cns ?? "",
    cep: p.cep ?? "",
    logradouro: p.logradouro,
    numero: p.numero,
    complemento: p.complemento ?? "",
    bairro: p.bairro,
    municipio: p.municipio,
    uf: p.uf ?? "",
    unidadeId: p.unidadeId ?? "",
    criarAcesso: false,
  };
}

function classeSeveridade(severidade: "leve" | "moderada" | "grave") {
  if (severidade === "grave") return "bg-destructive/15 text-destructive";
  if (severidade === "moderada") return "bg-amber-500/15 text-amber-900";
  return "bg-success/15 text-success";
}

function rotuloTipoEvento(tipo: string) {
  if (tipo === "consulta") return "Consulta";
  if (tipo === "cirurgia") return "Cirurgia";
  if (tipo === "exame") return "Exame";
  if (tipo === "emergencia") return "Emergência";
  return tipo;
}

export default function PaginaEditarPaciente() {
  const { id } = useParams<{ id: string }>();
  const { sessao } = useSessao();

  const [estadoCarga, setEstadoCarga] = useState<
    "carregando" | "pronto" | "nao_encontrado" | "falha_rede" | "negado"
  >("carregando");
  const [paciente, setPaciente] = useState<Paciente | null>(null);
  const [prontuario, setProntuario] = useState<ProntuarioPaciente | null>(null);
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [valor, setValor] = useState<ValoresPaciente>(valoresVazios);
  const [erro, setErro] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [removendo, setRemovendo] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [senha, setSenha] = useState<string | null>(null);
  const [emitindoSenha, setEmitindoSenha] = useState(false);

  const [editandoConvenio, setEditandoConvenio] = useState(false);
  const [plano, setPlano] = useState<string>(PLANOS_SUGERIDOS[0]);
  const [numeroCarteira, setNumeroCarteira] = useState("");
  const [titular, setTitular] = useState("");
  const [validadeConvenio, setValidadeConvenio] = useState("");
  const [convenioAtivo, setConvenioAtivo] = useState(true);
  const [erroConvenio, setErroConvenio] = useState<string | null>(null);
  const [gravandoConvenio, setGravandoConvenio] = useState(false);
  const [semeandoClinico, setSemeandoClinico] = useState(false);

  const seguindo = useRef(false);

  function mostrarFoto(url: string | null) {
    setFotoUrl((anterior) => {
      if (anterior) URL.revokeObjectURL(anterior);
      return url;
    });
  }

  async function carregarFoto(token: string, pacienteId: string) {
    const resposta = await baixarFotoPaciente(urlDaApiPublica(), token, pacienteId);
    mostrarFoto(resposta.ok ? URL.createObjectURL(resposta.corpo) : null);
  }

  function preencherConvenio(p: Paciente) {
    if (p.convenio) {
      setPlano(p.convenio.plano);
      setNumeroCarteira(p.convenio.numeroCarteira);
      setTitular(p.convenio.titular ?? "");
      setValidadeConvenio(p.convenio.validade ?? "");
      setConvenioAtivo(p.convenio.ativo);
    } else {
      setPlano(PLANOS_SUGERIDOS[0]);
      setNumeroCarteira("");
      setTitular("");
      setValidadeConvenio("");
      setConvenioAtivo(true);
    }
  }

  useEffect(
    () => () => {
      setFotoUrl((anterior) => {
        if (anterior) URL.revokeObjectURL(anterior);
        return null;
      });
    },
    [],
  );

  const carregar = useCallback(async () => {
    if (sessao.estado !== "token") return;
    setEstadoCarga("carregando");
    setErro(null);
    const base = urlDaApiPublica();
    const [ficha, catalogo] = await Promise.all([
      obterPaciente(base, sessao.token, id),
      listarUnidades(base, sessao.token),
    ]);
    if (!ficha.ok) {
      if (ficha.status === 401) {
        esquecerToken();
        mostrarAviso("Sessão inválida.");
        return;
      }
      if (ficha.status === 403) {
        setEstadoCarga("negado");
        return;
      }
      if (ficha.status === 404) {
        setEstadoCarga("nao_encontrado");
        return;
      }
      setEstadoCarga("falha_rede");
      return;
    }
    setPaciente(ficha.corpo);
    setValor(valoresDoPaciente(ficha.corpo));
    preencherConvenio(ficha.corpo);
    if (catalogo.ok) setUnidades(catalogo.corpo);
    setEstadoCarga("pronto");
    if (ficha.corpo.fotoChave) void carregarFoto(sessao.token, ficha.corpo.id);
    else mostrarFoto(null);

    const pront = await obterProntuarioPaciente(base, sessao.token, id);
    if (pront.ok) setProntuario(pront.corpo);
    else setProntuario(null);
  }, [sessao, id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function removerFoto() {
    if (sessao.estado !== "token" || seguindo.current || !paciente) return;
    seguindo.current = true;
    setRemovendo(true);
    setErro(null);
    try {
      const resposta = await removerFotoPaciente(urlDaApiPublica(), sessao.token, paciente.id);
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
        } else setErro(resposta.mensagem);
        return;
      }
      setPaciente(resposta.corpo);
      mostrarFoto(null);
      setArquivo(null);
      mostrarAviso("Foto removida.");
    } finally {
      setRemovendo(false);
      seguindo.current = false;
    }
  }

  async function salvar() {
    if (sessao.estado !== "token" || seguindo.current || !paciente) return;
    seguindo.current = true;
    setGravando(true);
    setErro(null);
    try {
      const resposta = await atualizarPaciente(
        urlDaApiPublica(),
        sessao.token,
        paciente.id,
        corpoDaApi(valor),
      );
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
        } else setErro(resposta.mensagem);
        return;
      }
      setPaciente(resposta.corpo);
      setValor(valoresDoPaciente(resposta.corpo));
      if (arquivo) {
        const foto = await enviarFotoPaciente(urlDaApiPublica(), sessao.token, paciente.id, arquivo);
        if (!foto.ok) {
          setErro(`Dados salvos, mas a foto não foi enviada: ${foto.mensagem}`);
          return;
        }
        setArquivo(null);
        setPaciente(foto.corpo);
        await carregarFoto(sessao.token, paciente.id);
      }
      mostrarAviso("Dados do paciente atualizados com sucesso.");
    } finally {
      setGravando(false);
      seguindo.current = false;
    }
  }

  async function gerarSenha() {
    if (sessao.estado !== "token" || !paciente || emitindoSenha) return;
    setEmitindoSenha(true);
    setErro(null);
    try {
      const resposta = await emitirSenhaTemporariaPaciente(urlDaApiPublica(), sessao.token, paciente.id);
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
        } else setErro(resposta.mensagem);
        return;
      }
      setSenha(resposta.corpo.senhaTemporaria);
    } finally {
      setEmitindoSenha(false);
    }
  }

  async function salvarConvenio() {
    if (sessao.estado !== "token" || !paciente) return;
    setErroConvenio(null);
    if (!plano.trim()) {
      setErroConvenio("Selecione ou informe o convênio/plano.");
      return;
    }
    if (numeroCarteira.trim().length < 3) {
      setErroConvenio("Número da Carteira deve ter pelo menos 3 caracteres.");
      return;
    }
    setGravandoConvenio(true);
    try {
      const resposta = await salvarConvenioPaciente(urlDaApiPublica(), sessao.token, paciente.id, {
        plano: plano.trim(),
        numeroCarteira: numeroCarteira.trim(),
        titular: titular.trim() || null,
        validade: validadeConvenio || null,
        ativo: convenioAtivo,
      });
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErroConvenio("Sessão inválida.");
        } else setErroConvenio(resposta.mensagem);
        return;
      }
      setPaciente((atual) => (atual ? { ...atual, convenio: resposta.corpo } : atual));
      setEditandoConvenio(false);
      mostrarAviso("Convênio registrado com sucesso.");
    } finally {
      setGravandoConvenio(false);
    }
  }

  async function carregarDemoClinico() {
    if (sessao.estado !== "token" || !paciente || semeandoClinico) return;
    setSemeandoClinico(true);
    try {
      const resposta = await semearProntuarioPaciente(urlDaApiPublica(), sessao.token, paciente.id);
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          mostrarAviso("Sessão inválida.");
        } else mostrarAviso(resposta.mensagem);
        return;
      }
      setProntuario(resposta.corpo);
      mostrarAviso("Prontuário de demonstração carregado.");
    } finally {
      setSemeandoClinico(false);
    }
  }

  if (sessao.estado === "falha") return <p className="text-destructive" role="alert">Sessão inválida.</p>;
  if (sessao.estado !== "token" || estadoCarga === "carregando") {
    return <p className="text-muted-foreground">Carregando ficha do paciente…</p>;
  }

  if (estadoCarga === "nao_encontrado") {
    return (
      <Card className="max-w-lg p-6">
        <p className="text-lg font-semibold text-foreground" role="alert">
          Paciente não encontrado.
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Verifique o identificador informado ou retorne à listagem geral de pacientes.
        </p>
        <div className="mt-4">
          <Button asChild variant="outline">
            <Link href="/cadastros/pacientes">Voltar para a lista</Link>
          </Button>
        </div>
      </Card>
    );
  }

  if (estadoCarga === "falha_rede" || !paciente) {
    return (
      <Card className="max-w-lg p-6">
        <p className="text-lg font-semibold text-destructive" role="alert">
          Não foi possível carregar os dados do paciente. Tente novamente.
        </p>
        <div className="mt-4 flex gap-2">
          <Button type="button" onClick={() => void carregar()}>
            Tentar novamente
          </Button>
          <Button asChild variant="outline">
            <Link href="/cadastros/pacientes">Voltar para a lista</Link>
          </Button>
        </div>
      </Card>
    );
  }

  if (estadoCarga === "negado") {
    return (
      <p className="text-destructive" role="alert">
        Sem permissão para gerenciar pacientes.
      </p>
    );
  }

  const idade = calcularIdade(paciente.nascimento);
  const ultimoVital =
    prontuario && prontuario.sinaisVitais.length > 0
      ? prontuario.sinaisVitais[prontuario.sinaisVitais.length - 1]
      : null;
  const eventos =
    prontuario?.registrosClinicos
      .slice()
      .sort((a, b) => b.dataEvento.localeCompare(a.dataEvento))
      .slice(0, 8) ?? [];
  const semClinico = !prontuario || !prontuario.temDadosClinicos;

  return (
    <div className="min-h-0 flex-1 space-y-6 overflow-auto pb-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/cadastros/pacientes"
            className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            ← Voltar para a lista
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">{paciente.nome}</h1>
            <Badge variant={paciente.situacao === "ativo" ? "success" : "default"}>
              {paciente.situacao === "ativo" ? "Ativo" : "Inativo"}
            </Badge>
            {paciente.tipoSanguineo ? <Badge variant="info">Tipo {paciente.tipoSanguineo}</Badge> : null}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            CPF {formatarCpf(paciente.cpf)}
            {idade !== null ? ` · ${idade} anos (${formatarDataBr(paciente.nascimento)})` : ""}
            {paciente.cns ? ` · CNS ${paciente.cns}` : ""}
          </p>
        </div>
        <Button type="button" variant="outline" disabled={emitindoSenha} onClick={() => void gerarSenha()}>
          {emitindoSenha ? "Gerando…" : "Gerar senha temporária"}
        </Button>
      </div>

      {senha ? (
        <Card className="max-w-lg border-primary/30 bg-primary/5 p-5">
          <p className="text-sm font-medium text-foreground">Senha temporária gerada</p>
          <p className="mt-1 text-sm text-muted-foreground">Anote agora — ela não aparece de novo.</p>
          <p className="mt-3 rounded-lg border border-border bg-background px-4 py-3 font-mono text-lg tracking-wide">
            {senha}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">App do paciente: http://localhost:3011/entrar</p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setSenha(null)}>
            Ocultar
          </Button>
        </Card>
      ) : null}

      <Card className="max-w-4xl">
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-xl">Dados cadastrais</CardTitle>
          <CardDescription>Altere identificação, contato, endereço e foto do paciente.</CardDescription>
        </CardHeader>
        <FormularioPaciente
          valor={valor}
          unidades={unidadesDoCliente(unidades, paciente.clienteId)}
          erro={erro}
          aoMudar={setValor}
          aoSalvar={() => void salvar()}
          textoSalvar="Salvar alterações"
          gravando={gravando}
          foto={{
            url: fotoUrl,
            arquivo,
            aoEscolher: setArquivo,
            aoRemover: () => void removerFoto(),
            removendo,
          }}
          cancelarHref="/cadastros/pacientes"
        />
      </Card>

      <Card className="max-w-4xl">
        <CardHeader className="border-b border-border/70 pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-xl">Convênio</CardTitle>
              <CardDescription>Plano, carteira e validade vinculados a este paciente.</CardDescription>
            </div>
            {!editandoConvenio ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  preencherConvenio(paciente);
                  setErroConvenio(null);
                  setEditandoConvenio(true);
                }}
              >
                {paciente.convenio ? "Editar convênio" : "Registrar Convênio"}
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {editandoConvenio ? (
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">
              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="text-sm font-medium text-foreground">Convênio / Plano</span>
                <input
                  className={CLASSE_CAMPO}
                  list="planos-sugeridos"
                  value={plano}
                  onChange={(evento) => setPlano(evento.target.value)}
                />
                <datalist id="planos-sugeridos">
                  {PLANOS_SUGERIDOS.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-foreground">Número da carteira</span>
                <input
                  className={CLASSE_CAMPO}
                  value={numeroCarteira}
                  onChange={(evento) => setNumeroCarteira(evento.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-foreground">Titular (opcional)</span>
                <input
                  className={CLASSE_CAMPO}
                  placeholder="Deixe vazio para o próprio paciente"
                  value={titular}
                  onChange={(evento) => setTitular(evento.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-foreground">Validade (opcional)</span>
                <input
                  type="date"
                  className={CLASSE_CAMPO}
                  value={validadeConvenio}
                  onChange={(evento) => setValidadeConvenio(evento.target.value)}
                />
              </label>
              <label className="flex items-center gap-2 pt-7">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-border"
                  checked={convenioAtivo}
                  onChange={(evento) => setConvenioAtivo(evento.target.checked)}
                />
                <span className="text-sm font-medium text-foreground">Convênio ativo</span>
              </label>
              {erroConvenio ? (
                <p className="text-sm text-destructive md:col-span-2" role="alert">
                  {erroConvenio}
                </p>
              ) : null}
            </div>
          ) : paciente.convenio ? (
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Plano</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{paciente.convenio.plano}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Carteira</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{paciente.convenio.numeroCarteira}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Titular</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">
                  {paciente.convenio.titular?.trim() ? paciente.convenio.titular : "O próprio"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Validade</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">
                  {formatarDataBr(paciente.convenio.validade)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Situação</dt>
                <dd className="mt-1">
                  <Badge variant={paciente.convenio.ativo ? "success" : "default"}>
                    {paciente.convenio.ativo ? "Ativo" : "Inativo"}
                  </Badge>
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhum convênio registrado.</p>
          )}
        </CardContent>
        {editandoConvenio ? (
          <CardFooter className="flex flex-wrap justify-end gap-2 border-t border-border/70 bg-muted/15 py-4">
            <Button
              type="button"
              variant="outline"
              disabled={gravandoConvenio}
              onClick={() => {
                setEditandoConvenio(false);
                setErroConvenio(null);
                preencherConvenio(paciente);
              }}
            >
              Cancelar
            </Button>
            <Button type="button" disabled={gravandoConvenio} onClick={() => void salvarConvenio()}>
              {gravandoConvenio ? "Salvando…" : "Salvar convênio"}
            </Button>
          </CardFooter>
        ) : null}
      </Card>

      <Card className="max-w-4xl">
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-xl">Resumo clínico</CardTitle>
          <CardDescription>Somente leitura. Sem CRUD clínico nesta entrega.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6 pt-6">
          {semClinico ? (
            <div className="rounded-lg border border-dashed border-border bg-muted/15 p-5">
              <p className="text-sm text-muted-foreground">
                Ainda não há registros clínicos para este paciente.
              </p>
              <Button
                type="button"
                className="mt-3"
                disabled={semeandoClinico}
                onClick={() => void carregarDemoClinico()}
              >
                {semeandoClinico ? "Carregando…" : "Carregar dados de demonstração"}
              </Button>
            </div>
          ) : (
            <>
              {ultimoVital ? (
                <section>
                  <h3 className="text-sm font-semibold text-foreground">Sinais vitais mais recentes</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Medidos em {formatarDataBr(ultimoVital.medidoEm.slice(0, 10))}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    <DadoVital
                      rotulo="PA"
                      valor={`${ultimoVital.pressaoSistolica}/${ultimoVital.pressaoDiastolica}`}
                    />
                    <DadoVital rotulo="FC" valor={`${ultimoVital.frequenciaCardiaca} bpm`} />
                    <DadoVital rotulo="Temp." valor={`${ultimoVital.temperatura.toFixed(1)} °C`} />
                    <DadoVital rotulo="SpO₂" valor={`${ultimoVital.spo2}%`} />
                    <DadoVital rotulo="Peso" valor={`${ultimoVital.peso} kg`} />
                    <DadoVital
                      rotulo="FR"
                      valor={
                        ultimoVital.frequenciaRespiratoria != null
                          ? `${ultimoVital.frequenciaRespiratoria} rpm`
                          : "—"
                      }
                    />
                  </div>
                </section>
              ) : null}

              <section>
                <h3 className="text-sm font-semibold text-foreground">Alergias</h3>
                {prontuario!.alergias.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">Nenhuma alergia registrada.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {prontuario!.alergias.map((alergia) => (
                      <li
                        key={alergia.id}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 px-3 py-2 text-sm"
                      >
                        <span className="font-medium text-foreground">{alergia.alergeno}</span>
                        <span className="text-muted-foreground">— {alergia.reacao}</span>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${classeSeveridade(alergia.severidade)}`}
                        >
                          {alergia.severidade}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <h3 className="text-sm font-semibold text-foreground">Medicamentos</h3>
                {prontuario!.medicamentos.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">Nenhum medicamento registrado.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {prontuario!.medicamentos.map((med) => (
                      <li key={med.id} className="rounded-lg border border-border/70 px-3 py-2 text-sm">
                        <p className="font-medium text-foreground">
                          {med.nome}{" "}
                          <span className="font-normal text-muted-foreground">
                            {med.dosagem} · {med.frequencia}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Desde {formatarDataBr(med.inicio)}
                          {med.fim ? ` até ${formatarDataBr(med.fim)}` : ""} · {med.prescritor}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <h3 className="text-sm font-semibold text-foreground">Eventos recentes</h3>
                {eventos.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">Nenhum evento clínico registrado.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {eventos.map((evento) => (
                      <li key={evento.id} className="rounded-lg border border-border/70 px-3 py-2 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="info">{rotuloTipoEvento(evento.tipo)}</Badge>
                          <span className="text-xs text-muted-foreground">
                            {formatarDataBr(evento.dataEvento.slice(0, 10))}
                          </span>
                        </div>
                        <p className="mt-1 font-medium text-foreground">
                          {evento.condicao ?? evento.descricao}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{evento.profissional}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function DadoVital({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-lg border border-border/70 bg-muted/10 px-3 py-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{rotulo}</p>
      <p className="mt-0.5 text-sm font-semibold text-foreground">{valor}</p>
    </div>
  );
}
