"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { criarPaciente, enviarFotoPaciente, listarUnidades, type Unidade } from "@todasaude/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { esquecerToken } from "../../profissionais/sessao";
import { urlDaApiPublica, useSessao } from "../../profissionais/acesso";
import { corpoDaApi, FormularioPaciente, valoresVazios, type ValoresPaciente } from "../formulario";

const SENHA_VISTA = "todasaude.gestao.paciente.senha-vista";

export default function PaginaNovoPaciente() {
  const { sessao } = useSessao();
  const [valor, setValor] = useState<ValoresPaciente>(valoresVazios);
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [negado, setNegado] = useState(false);
  const [senha, setSenha] = useState<string | null>(null);
  const [vista, setVista] = useState<boolean | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [gravando, setGravando] = useState(false);
  const [criadoId, setCriadoId] = useState<string | null>(null);
  const seguindo = useRef(false);

  useEffect(() => {
    setVista(sessionStorage.getItem(SENHA_VISTA) === "1");
  }, []);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void listarUnidades(urlDaApiPublica(), sessao.token).then((resposta) => {
      if (!ativo) return;
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
        } else if (resposta.status === 403) setNegado(true);
        else setErro(resposta.mensagem);
        return;
      }
      setUnidades(resposta.corpo);
    });
    return () => {
      ativo = false;
    };
  }, [sessao]);

  async function salvar() {
    if (sessao.estado !== "token" || seguindo.current) return;
    seguindo.current = true;
    setGravando(true);
    setErro(null);
    try {
      let id = criadoId;
      if (!id) {
        const resposta = await criarPaciente(
          urlDaApiPublica(),
          sessao.token,
          corpoDaApi(valor, { incluirCriarAcesso: true }),
        );
        if (!resposta.ok) {
          if (resposta.status === 401) {
            esquecerToken();
            setErro("Sessão inválida.");
          } else if (resposta.status === 403) setNegado(true);
          else setErro(resposta.mensagem);
          return;
        }
        id = resposta.corpo.id;
        setCriadoId(id);
        if (resposta.corpo.senhaTemporaria) {
          sessionStorage.setItem(SENHA_VISTA, "1");
          setSenha(resposta.corpo.senhaTemporaria);
        }
      }
      if (arquivo && id) {
        const foto = await enviarFotoPaciente(urlDaApiPublica(), sessao.token, id, arquivo);
        if (!foto.ok) {
          setErro(`Paciente cadastrado, mas a foto não foi enviada: ${foto.mensagem}`);
          return;
        }
        setArquivo(null);
      }
    } finally {
      setGravando(false);
      seguindo.current = false;
    }
  }

  if (sessao.estado === "falha") return <p className="text-destructive" role="alert">Sessão inválida.</p>;
  if (negado) {
    return (
      <p className="text-destructive" role="alert">
        Sem permissão para gerenciar pacientes.
      </p>
    );
  }

  if (senha) {
    return (
      <div className="min-h-0 flex-1 overflow-auto pb-6">
        <Card className="max-w-lg p-6">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Paciente cadastrado</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Anote a senha temporária. Ela não aparece de novo.
          </p>
          <p className="mt-4 rounded-lg border border-border bg-muted/30 px-4 py-3 font-mono text-lg tracking-wide text-foreground">
            {senha}
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            App do paciente: <span className="font-medium text-foreground">http://localhost:3011/entrar</span>
          </p>
          {erro ? (
            <p className="mt-3 text-sm text-destructive" role="alert">
              {erro}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2">
            {erro && arquivo ? (
              <Button type="button" onClick={() => void salvar()}>
                Enviar a foto de novo
              </Button>
            ) : null}
            {criadoId ? (
              <Button asChild variant="outline">
                <Link href={`/cadastros/pacientes/${criadoId}`}>Abrir ficha</Link>
              </Button>
            ) : null}
            <Button asChild variant={erro && arquivo ? "outline" : "default"}>
              <Link href="/cadastros/pacientes">Voltar para a lista</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (vista === null) return <p className="text-muted-foreground">Consultando a API…</p>;
  if (vista) {
    return (
      <div className="min-h-0 flex-1 overflow-auto pb-6">
        <Card className="max-w-lg p-6">
          <p className="text-lg font-semibold text-foreground">A senha temporária já foi exibida.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => {
                sessionStorage.removeItem(SENHA_VISTA);
                setVista(false);
                setCriadoId(null);
                setValor(valoresVazios);
                setArquivo(null);
                setErro(null);
              }}
            >
              Cadastrar outro
            </Button>
            <Button asChild variant="outline">
              <Link href="/cadastros/pacientes">Voltar para a lista</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (criadoId && !senha) {
    return (
      <div className="min-h-0 flex-1 overflow-auto pb-6">
        <Card className="max-w-lg p-6">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Paciente cadastrado</h1>
          {erro ? (
            <p className="mt-3 text-sm text-destructive" role="alert">
              {erro}
            </p>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Cadastro concluído com sucesso.</p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {erro && arquivo ? (
              <Button type="button" onClick={() => void salvar()}>
                Enviar a foto de novo
              </Button>
            ) : null}
            <Button asChild>
              <Link href={`/cadastros/pacientes/${criadoId}`}>Abrir ficha</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/cadastros/pacientes">Voltar para a lista</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (sessao.estado !== "token") return <p className="text-muted-foreground">Consultando a API…</p>;

  return (
    <div className="min-h-0 flex-1 overflow-auto pb-6">
      <div className="mb-4">
        <Link
          href="/cadastros/pacientes"
          className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          ← Voltar para pacientes
        </Link>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">Novo paciente</h1>
      </div>

      <Card className="max-w-4xl">
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-xl">Identificação, contato e endereço</CardTitle>
          <CardDescription>
            Cadastre o paciente com validação de CPF e endereço. Campos marcados com * são obrigatórios.
          </CardDescription>
        </CardHeader>
        <FormularioPaciente
          valor={valor}
          unidades={unidades}
          erro={erro}
          aoMudar={setValor}
          aoSalvar={() => void salvar()}
          textoSalvar="Salvar paciente"
          gravando={gravando}
          foto={{ url: null, arquivo, aoEscolher: setArquivo }}
          mostrarCriarAcesso
          cancelarHref="/cadastros/pacientes"
        />
      </Card>
    </div>
  );
}
