"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  atualizarProfissional,
  emitirSenhaTemporaria,
  listarCbos,
  obterProfissional,
  type CboItem,
  type CorpoProfissional,
  type FichaProfissional,
} from "@todasaude/api-client";
import { esquecerToken } from "../sessao";
import { SEM_PERMISSAO, urlDaApiPublica, useSessao } from "../acesso";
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
  const parametros = useParams<{ id: string }>();
  const id = parametros.id;
  const { sessao } = useSessao();
  const [valor, setValor] = useState<CorpoProfissional>(corpoVazio);
  const [cbos, setCbos] = useState<CboItem[]>([]);
  const [situacao, setSituacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [negado, setNegado] = useState(false);
  const [pronta, setPronta] = useState(false);
  const [senha, setSenha] = useState<string | null>(null);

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
    });
    return () => {
      ativo = false;
    };
  }, [sessao, id]);

  async function salvar() {
    if (sessao.estado !== "token") return;
    setErro(null);
    const resposta = await atualizarProfissional(urlDaApiPublica(), sessao.token, id, valor);
    if (!resposta.ok) {
      if (resposta.status === 401) {
        esquecerToken();
        setErro("Sessão inválida.");
      }
      else if (resposta.status === 403) setNegado(true);
      else setErro(resposta.mensagem);
      return;
    }
    setSituacao(resposta.corpo.situacao);
    setValor(valorDaFicha(resposta.corpo));
  }

  async function novaSenha() {
    if (sessao.estado !== "token") return;
    setErro(null);
    const resposta = await emitirSenhaTemporaria(urlDaApiPublica(), sessao.token, id);
    if (!resposta.ok) {
      if (resposta.status === 401) {
        esquecerToken();
        setErro("Sessão inválida.");
      }
      else if (resposta.status === 403) setNegado(true);
      else setErro(resposta.mensagem);
      return;
    }
    setSenha(resposta.corpo.senhaTemporaria);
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
      <div className="panel">
        {senha ? (
          <>
            <p>{senha}</p>
            <p>Esta senha não aparece de novo.</p>
            <p>http://localhost:3012/entrar</p>
          </>
        ) : null}
        <FormularioProfissional
          valor={valor}
          cbos={cbos}
          situacao={situacao}
          erro={erro}
          aoMudar={setValor}
          aoSalvar={() => void salvar()}
          textoSalvar="Salvar"
        />
        {situacao === "convite_pendente" ? (
          <p>
            <button className="btn primary" type="button" onClick={() => void novaSenha()}>
              Nova senha temporária
            </button>
          </p>
        ) : null}
      </div>
    </>
  );
}
