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
  removerFotoPaciente,
  type Paciente,
  type Unidade,
} from "@todasaude/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { mostrarAviso } from "../../../aviso";
import { esquecerToken } from "../../profissionais/sessao";
import { urlDaApiPublica, useSessao } from "../../profissionais/acesso";
import { calcularIdade, formatarCpf, formatarDataBr, formatarTelefone } from "../formato";
import {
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

export default function PaginaEditarPaciente() {
  const { id } = useParams<{ id: string }>();
  const { sessao } = useSessao();

  const [estadoCarga, setEstadoCarga] = useState<
    "carregando" | "pronto" | "nao_encontrado" | "falha_rede" | "negado"
  >("carregando");
  const [paciente, setPaciente] = useState<Paciente | null>(null);
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [valor, setValor] = useState<ValoresPaciente>(valoresVazios);
  const [erro, setErro] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [removendo, setRemovendo] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [senha, setSenha] = useState<string | null>(null);
  const [emitindoSenha, setEmitindoSenha] = useState(false);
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
    if (catalogo.ok) setUnidades(catalogo.corpo);
    setEstadoCarga("pronto");
    if (ficha.corpo.fotoChave) void carregarFoto(sessao.token, ficha.corpo.id);
    else mostrarFoto(null);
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
          <CardDescription>Altere identificação, contato, endereço e foto. Convênio e resumo clínico entram na próxima entrega.</CardDescription>
        </CardHeader>
        <FormularioPaciente
          valor={valor}
          unidades={unidades}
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
    </div>
  );
}
