"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  atualizarProfissional,
  baixarFotoProfissional,
  emitirSenhaTemporaria,
  enviarFotoProfissional,
  listarCbos,
  obterProfissional,
  removerFotoProfissional,
  type CboItem,
  type CorpoProfissional,
  type FichaProfissional,
} from "@todasaude/api-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { esquecerToken } from "../sessao";
import { SEM_PERMISSAO, urlDaApiPublica, useSessao } from "../acesso";
import { AvisoSalvo, pausarSalvo } from "../aviso";
import { corpoVazio, FormularioProfissional } from "../formulario";

function textoOuVazio(valor: string | null) {
  return valor ?? "";
}

function valorDaFicha(ficha: FichaProfissional): CorpoProfissional {
  return {
    nome: ficha.nome,
    email: ficha.email,
    cbo: ficha.cbo,
    numeroConselho: ficha.numeroConselho,
    ufConselho: ficha.ufConselho,
    unidade: ficha.unidade,
    equipe: ficha.equipe,
    microarea: ficha.microarea,
    cpf: textoOuVazio(ficha.cpf),
    cns: textoOuVazio(ficha.cns),
    nascimento: textoOuVazio(ficha.nascimento),
    sexo: textoOuVazio(ficha.sexo),
    cor: textoOuVazio(ficha.cor),
    etnia: textoOuVazio(ficha.etnia),
    naturalidade: textoOuVazio(ficha.naturalidade),
    nacionalidade: textoOuVazio(ficha.nacionalidade),
    escolaridade: textoOuVazio(ficha.escolaridade),
    telefone: textoOuVazio(ficha.telefone),
    cep: textoOuVazio(ficha.cep),
    logradouro: textoOuVazio(ficha.logradouro),
    numero: textoOuVazio(ficha.numero),
    complemento: textoOuVazio(ficha.complemento),
    bairro: textoOuVazio(ficha.bairro),
    municipio: textoOuVazio(ficha.municipio),
    uf: textoOuVazio(ficha.uf),
    cnes: textoOuVazio(ficha.cnes),
    cnpj: textoOuVazio(ficha.cnpj),
    tipoVinculo: textoOuVazio(ficha.tipoVinculo),
    cargaHoraria: ficha.cargaHoraria ?? "",
  };
}

export default function EditarProfissional() {
  const roteador = useRouter();
  const parametros = useParams<{ id: string }>();
  const id = parametros.id;
  const { sessao } = useSessao();
  const [valor, setValor] = useState<CorpoProfissional>(corpoVazio);
  const [cbos, setCbos] = useState<CboItem[]>([]);
  const [situacao, setSituacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [negado, setNegado] = useState(false);
  const [pronta, setPronta] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [removendo, setRemovendo] = useState(false);
  const [senha, setSenha] = useState<string | null>(null);
  const [emitindoSenha, setEmitindoSenha] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const seguindo = useRef(false);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  function mostrarFoto(url: string | null) {
    setFotoUrl((anterior) => {
      if (anterior) URL.revokeObjectURL(anterior);
      return url;
    });
  }

  async function carregarFoto(token: string) {
    const resposta = await baixarFotoProfissional(urlDaApiPublica(), token, id);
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

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void Promise.all([
      listarCbos(urlDaApiPublica(), sessao.token),
      obterProfissional(urlDaApiPublica(), sessao.token, id),
    ]).then(([catalogo, ficha]) => {
      if (!ativo) return;
      if (!catalogo.ok || !ficha.ok) {
        const falha = !ficha.ok ? ficha : catalogo;
        if (!falha.ok && falha.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
        }
        else if (!falha.ok && falha.status === 403) setNegado(true);
        else if (!falha.ok) setErro(falha.mensagem);
        return;
      }
      setCbos(catalogo.corpo);
      setValor(valorDaFicha(ficha.corpo));
      setSituacao(ficha.corpo.situacao);
      setPronta(true);
      if (ficha.corpo.temFoto) void carregarFoto(sessao.token);
    });
    return () => {
      ativo = false;
    };
  }, [sessao, id]);

  async function removerFoto() {
    if (sessao.estado !== "token" || seguindo.current) return;
    seguindo.current = true;
    setRemovendo(true);
    setErro(null);
    try {
      const resposta = await removerFotoProfissional(urlDaApiPublica(), sessao.token, id);
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
        } else if (resposta.status === 403) setNegado(true);
        else setErro(resposta.mensagem);
        return;
      }
      mostrarFoto(null);
    } finally {
      setRemovendo(false);
      seguindo.current = false;
    }
  }

  async function gerarSenha() {
    if (sessao.estado !== "token" || seguindo.current) return;
    seguindo.current = true;
    setEmitindoSenha(true);
    setErro(null);
    setSenha(null);
    try {
      const resposta = await emitirSenhaTemporaria(urlDaApiPublica(), sessao.token, id);
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
        } else if (resposta.status === 403) setNegado(true);
        else setErro(resposta.mensagem);
        return;
      }
      setSenha(resposta.corpo.senhaTemporaria);
    } finally {
      setEmitindoSenha(false);
      seguindo.current = false;
    }
  }

  async function salvar() {
    if (sessao.estado !== "token" || seguindo.current) return;
    seguindo.current = true;
    setErro(null);
    try {
      const resposta = await atualizarProfissional(urlDaApiPublica(), sessao.token, id, valor);
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
        } else if (resposta.status === 403) setNegado(true);
        else setErro(resposta.mensagem);
        return;
      }
      setSituacao(resposta.corpo.situacao);
      setValor(valorDaFicha(resposta.corpo));
      if (arquivo) {
        const foto = await enviarFotoProfissional(urlDaApiPublica(), sessao.token, id, arquivo);
        if (!foto.ok) {
          setErro(`Dados salvos, mas a foto não foi enviada: ${foto.mensagem}`);
          return;
        }
        setArquivo(null);
        await carregarFoto(sessao.token);
      }
      setSalvo(true);
      await pausarSalvo();
      if (vivo.current) roteador.push("/cadastros/profissionais");
    } finally {
      seguindo.current = false;
    }
  }

  if (sessao.estado === "falha") return <p>Sessão inválida.</p>;
  if (negado) return <p>{SEM_PERMISSAO}</p>;
  if (sessao.estado !== "token" || !pronta) {
    if (erro) return <p>{erro}</p>;
    return <p>Consultando a API…</p>;
  }

  return (
    <>
      <div className="person">
        <h1>{valor.nome}</h1>
      </div>
      {situacao === "convite_pendente" ? (
        <div className="mb-4 flex flex-col items-start gap-3">
          <Button type="button" variant="outline" disabled={emitindoSenha} onClick={() => void gerarSenha()}>
            {emitindoSenha ? "Gerando…" : "Gerar senha temporária"}
          </Button>
          {senha ? (
            <Card className="max-w-lg border-primary/30 bg-primary/5 p-5" role="status">
              <p className="text-sm font-medium text-foreground">Senha temporária gerada</p>
              <p className="mt-3 rounded-lg border border-border bg-background px-4 py-3 font-mono text-lg tracking-wide">
                {senha}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Esta senha não aparece de novo. Entregue pessoalmente ao profissional, depois de conferir o documento com foto.
              </p>
            </Card>
          ) : null}
        </div>
      ) : null}
      <div className="panel">
        {salvo ? <AvisoSalvo /> : null}
        <FormularioProfissional
          valor={valor}
          cbos={cbos}
          situacao={situacao}
          erro={erro}
          aoMudar={setValor}
          aoSalvar={() => void salvar()}
          textoSalvar="Salvar"
          foto={{ url: fotoUrl, arquivo, aoEscolher: setArquivo, aoRemover: () => void removerFoto(), removendo }}
        />
      </div>
    </>
  );
}
