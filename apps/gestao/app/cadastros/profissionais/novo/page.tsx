"use client";

import { useEffect, useState } from "react";
import { criarProfissional, listarCbos, type CboItem, type CorpoProfissional } from "@todasaude/api-client";
import { esquecerToken } from "../sessao";
import { SEM_PERMISSAO, urlDaApiPublica, useSessao } from "../acesso";
import { corpoVazio, FormularioProfissional } from "../formulario";

const SENHA_VISTA = "todasaude.gestao.senha-vista";

export default function NovoProfissional() {
  const { sessao } = useSessao();
  const [valor, setValor] = useState<CorpoProfissional>(corpoVazio);
  const [cbos, setCbos] = useState<CboItem[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [negado, setNegado] = useState(false);
  const [senha, setSenha] = useState<string | null>(null);
  const [vista, setVista] = useState<boolean | null>(null);

  useEffect(() => {
    setVista(sessionStorage.getItem(SENHA_VISTA) === "1");
  }, []);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void listarCbos(urlDaApiPublica(), sessao.token).then((resposta) => {
      if (!ativo) return;
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
        }
        else if (resposta.status === 403) setNegado(true);
        else setErro(resposta.mensagem);
        return;
      }
      setCbos(resposta.corpo);
    });
    return () => {
      ativo = false;
    };
  }, [sessao]);

  async function salvar() {
    if (sessao.estado !== "token") return;
    setErro(null);
    const resposta = await criarProfissional(urlDaApiPublica(), sessao.token, valor);
    if (!resposta.ok) {
      if (resposta.status === 401) {
        esquecerToken();
        setErro("Sessão inválida.");
      }
      else if (resposta.status === 403) setNegado(true);
      else setErro(resposta.mensagem);
      return;
    }
    sessionStorage.setItem(SENHA_VISTA, "1");
    setSenha(resposta.corpo.senhaTemporaria);
  }

  if (sessao.estado === "falha") return <p>Sessão inválida.</p>;
  if (negado) return <p>{SEM_PERMISSAO}</p>;
  if (senha) {
    return (
      <main>
        <p>{senha}</p>
        <p>Esta senha não aparece de novo.</p>
        <p>http://localhost:3012/entrar</p>
      </main>
    );
  }
  if (vista === null) return <p>Consultando a API…</p>;
  if (vista) {
    return (
      <main>
        <p>A senha temporária já foi exibida.</p>
        <button
          type="button"
          onClick={() => {
            sessionStorage.removeItem(SENHA_VISTA);
            setVista(false);
          }}
        >
          Cadastrar outro
        </button>
      </main>
    );
  }
  if (sessao.estado !== "token") return <p>Consultando a API…</p>;

  return (
    <>
      <div className="person">
        <h1>Novo profissional</h1>
      </div>
      <div className="panel">
        <FormularioProfissional
          valor={valor}
          cbos={cbos}
          erro={erro}
          aoMudar={setValor}
          aoSalvar={() => void salvar()}
          textoSalvar="Salvar"
        />
      </div>
    </>
  );
}
