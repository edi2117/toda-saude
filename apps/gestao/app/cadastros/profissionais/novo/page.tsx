"use client";

import { useEffect, useRef, useState } from "react";
import {
  criarProfissional,
  enviarFotoProfissional,
  listarCbos,
  listarClientes,
  type CboItem,
  type Cliente,
  type CorpoProfissional,
} from "@todasaude/api-client";
import { clienteEscolhidoInicial, corpoComCliente } from "@/lib/cliente-cadastro";
import { garantirUsuarioDaSessao } from "../credencial";
import { esquecerToken } from "../sessao";
import { SEM_PERMISSAO, urlDaApiPublica, useSessao } from "../acesso";
import { corpoVazio, FormularioProfissional } from "../formulario";

const SENHA_VISTA = "todasaude.gestao.senha-vista";

export default function NovoProfissional() {
  const { sessao } = useSessao();
  const [valor, setValor] = useState<CorpoProfissional>(corpoVazio);
  const [cbos, setCbos] = useState<CboItem[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [clienteId, setClienteId] = useState("");
  const [ehAdmin, setEhAdmin] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [negado, setNegado] = useState(false);
  const [senha, setSenha] = useState<string | null>(null);
  const [vista, setVista] = useState<boolean | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const seguindo = useRef(false);
  const criadoId = useRef<string | null>(null);

  useEffect(() => {
    setVista(sessionStorage.getItem(SENHA_VISTA) === "1");
  }, []);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    const token = sessao.token;
    void listarCbos(urlDaApiPublica(), token).then((resposta) => {
      if (!ativo) return;
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
        } else if (resposta.status === 403) setNegado(true);
        else setErro(resposta.mensagem);
        return;
      }
      setCbos(resposta.corpo);
    });
    void garantirUsuarioDaSessao().then((usuario) => {
      if (!ativo) return;
      const admin = usuario?.perfil === "admin";
      setEhAdmin(admin);
      if (!admin) return;
      void listarClientes(urlDaApiPublica(), token).then((resposta) => {
        if (!ativo) return;
        if (!resposta.ok) {
          if (resposta.status === 401) {
            esquecerToken();
            setErro("Sessão inválida.");
          } else if (resposta.status === 403) setNegado(true);
          else setErro(resposta.mensagem);
          return;
        }
        setClientes(resposta.corpo);
        setClienteId(clienteEscolhidoInicial(resposta.corpo));
      });
    });
    return () => {
      ativo = false;
    };
  }, [sessao]);

  async function salvar() {
    if (sessao.estado !== "token" || seguindo.current) return;
    seguindo.current = true;
    setErro(null);
    try {
      if (!criadoId.current) {
        const resposta = await criarProfissional(
          urlDaApiPublica(),
          sessao.token,
          corpoComCliente(valor, ehAdmin ? clienteId : ""),
        );
        if (!resposta.ok) {
          if (resposta.status === 401) {
            esquecerToken();
            setErro("Sessão inválida.");
          } else if (resposta.status === 403) setNegado(true);
          else setErro(resposta.mensagem);
          return;
        }
        criadoId.current = resposta.corpo.id;
        sessionStorage.setItem(SENHA_VISTA, "1");
        setSenha(resposta.corpo.senhaTemporaria);
      }
      if (arquivo) {
        const foto = await enviarFotoProfissional(urlDaApiPublica(), sessao.token, criadoId.current, arquivo);
        if (!foto.ok) {
          setErro(`Profissional cadastrado, mas a foto não foi enviada: ${foto.mensagem}`);
          return;
        }
        setArquivo(null);
      }
    } finally {
      seguindo.current = false;
    }
  }

  if (sessao.estado === "falha") return <p>Sessão inválida.</p>;
  if (negado) return <p>{SEM_PERMISSAO}</p>;
  if (senha) {
    return (
      <main>
        <p>{senha}</p>
        <p>Esta senha não aparece de novo.</p>
        <p>http://localhost:3012/entrar</p>
        <p>
          Entre na estação com o e-mail do cadastro e esta senha. No primeiro acesso, a estação pede uma senha nova.
        </p>
        {erro ? <p style={{ fontSize: 14, color: "#9f1239" }}>{erro}</p> : null}
        {erro && arquivo ? (
          <button className="btn primary" type="button" onClick={() => void salvar()}>
            Enviar a foto de novo
          </button>
        ) : null}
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
          clientes={ehAdmin ? clientes : undefined}
          clienteId={ehAdmin ? clienteId : ""}
          aoMudarCliente={setClienteId}
          erro={erro}
          aoMudar={setValor}
          aoSalvar={() => void salvar()}
          textoSalvar="Salvar"
          foto={{ url: null, arquivo, aoEscolher: setArquivo }}
        />
      </div>
    </>
  );
}
