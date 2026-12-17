"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { esquecerToken, guardarToken, sair, urlDaApi, urlDaAutenticacao } from "../sessao";

const SEM_RESPOSTA = "A API ainda não respondeu.";
const SENHA_DEFINIDA = "Senha definida. Entre com a senha nova.";

type PrimeiroAcesso = { token: string; login: string; senhaTemporaria: string };
type Retorno = { status: number; corpo: Record<string, unknown> };

export default function Entrar() {
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [aviso, setAviso] = useState("");
  const [primeiroAcesso, setPrimeiroAcesso] = useState<PrimeiroAcesso | null>(null);

  function irParaAgenda(token: string) {
    guardarToken(token);
    router.replace("/agenda");
  }

  return (
    <main className="estreito">
      {primeiroAcesso ? (
        <FormularioSenha
          acesso={primeiroAcesso}
          aoAtivar={irParaAgenda}
          aoVoltar={() => {
            setAviso(SENHA_DEFINIDA);
            setPrimeiroAcesso(null);
          }}
        />
      ) : (
        <FormularioLogin
          login={login}
          setLogin={setLogin}
          aviso={aviso}
          aoTentar={() => setAviso("")}
          aoAtivar={irParaAgenda}
          aoPedirSenha={setPrimeiroAcesso}
        />
      )}
    </main>
  );
}

function FormularioLogin({
  login,
  setLogin,
  aviso,
  aoTentar,
  aoAtivar,
  aoPedirSenha,
}: {
  login: string;
  setLogin: (login: string) => void;
  aviso: string;
  aoTentar: () => void;
  aoAtivar: (token: string) => void;
  aoPedirSenha: (acesso: PrimeiroAcesso) => void;
}) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    aoTentar();
    setErro("");
    setEnviando(true);
    const falha = await entrar();
    if (falha) {
      setErro(falha);
      setEnviando(false);
    }
  }

  async function entrar(): Promise<string | null> {
    const token = await abrirSessao(login, senha);
    if (!token) return "Login ou senha não conferem.";
    esquecerToken();
    const eu = await lerEu(token);
    if (eu.status !== 200) return mensagemDe(eu) ?? SEM_RESPOSTA;
    if (eu.corpo.tipo !== "profissional") {
      await sair(token);
      return "Esta estação é só para a equipe da unidade.";
    }
    if (eu.corpo.situacao === "ativo") {
      aoAtivar(token);
      return null;
    }
    if (eu.corpo.situacao === "convite_pendente") {
      aoPedirSenha({ token, login, senhaTemporaria: senha });
      return null;
    }
    await sair(token);
    return "Esta conta está inativa.";
  }

  return (
    <>
      <h1>Entrar</h1>
      <form className="formulario" onSubmit={aoEnviar}>
        <div className="campo">
          <label htmlFor="login">Login</label>
          <input
            id="login"
            autoComplete="username"
            autoCapitalize="none"
            value={login}
            onChange={(evento) => setLogin(evento.target.value)}
          />
        </div>
        <div className="campo">
          <label htmlFor="senha">Senha</label>
          <input
            id="senha"
            type="password"
            autoComplete="current-password"
            autoFocus={aviso !== ""}
            value={senha}
            onChange={(evento) => setSenha(evento.target.value)}
          />
        </div>
        <button className="btn primario" type="submit" disabled={enviando}>
          Entrar
        </button>
      </form>
      {aviso ? (
        <p className="situacao" role="status">
          {aviso}
        </p>
      ) : null}
      {erro ? (
        <p className="erro" role="alert">
          {erro}
        </p>
      ) : null}
    </>
  );
}

function FormularioSenha({
  acesso,
  aoAtivar,
  aoVoltar,
}: {
  acesso: PrimeiroAcesso;
  aoAtivar: (token: string) => void;
  aoVoltar: () => void;
}) {
  const [senhaNova, setSenhaNova] = useState("");
  const [repeticao, setRepeticao] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    if (senhaNova !== repeticao) {
      setErro("As senhas não são iguais.");
      return;
    }
    setEnviando(true);
    const falha = await definir();
    if (falha) {
      setErro(falha);
      setEnviando(false);
    }
  }

  async function definir(): Promise<string | null> {
    const troca = await pedir(`${urlDaAutenticacao()}/v1/senha`, {
      method: "PUT",
      headers: {
        authorization: `Bearer ${acesso.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ senhaAtual: acesso.senhaTemporaria, senhaNova }),
    });
    const trocou = troca.status === 200;
    const falha = mensagemDe(troca) ?? "Não foi possível confirmar a troca da senha. Tente novamente.";
    if (!trocou && !trocaIncerta(troca.status)) return falha;

    const token = await abrirSessao(acesso.login, senhaNova);
    if (!token) {
      if (!trocou) return falha;
      aoVoltar();
      return null;
    }
    const eu = await lerEu(token);
    if (eu.status === 200 && eu.corpo.situacao === "ativo") {
      aoAtivar(token);
    } else {
      aoVoltar();
    }
    return null;
  }

  return (
    <>
      <h1>Defina a sua senha</h1>
      <form className="formulario" onSubmit={aoEnviar}>
        <div className="campo">
          <label htmlFor="senha-nova">Senha nova</label>
          <input
            id="senha-nova"
            type="password"
            autoComplete="new-password"
            aria-describedby="dica-senha"
            autoFocus
            value={senhaNova}
            onChange={(evento) => setSenhaNova(evento.target.value)}
          />
          <p className="dica" id="dica-senha">
            De 8 a 128 caracteres, diferente da senha temporária.
          </p>
        </div>
        <div className="campo">
          <label htmlFor="repeticao">Repita a senha nova</label>
          <input
            id="repeticao"
            type="password"
            autoComplete="new-password"
            value={repeticao}
            onChange={(evento) => setRepeticao(evento.target.value)}
          />
        </div>
        <button className="btn primario" type="submit" disabled={enviando}>
          Salvar senha
        </button>
      </form>
      {erro ? (
        <p className="erro" role="alert">
          {erro}
        </p>
      ) : null}
    </>
  );
}

// A senha é gravada antes de as sessões encerrarem: estas respostas não dizem se ela mudou.
function trocaIncerta(status: number) {
  return status === 0 || status === 401 || status === 409 || status >= 500;
}

async function abrirSessao(login: string, senha: string): Promise<string | null> {
  const { status, corpo } = await pedir(`${urlDaAutenticacao()}/v1/sessoes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ login, senha }),
  });
  const aceita = status >= 200 && status < 300;
  return aceita && typeof corpo.token === "string" ? corpo.token : null;
}

function lerEu(token: string) {
  return pedir(`${urlDaApi()}/eu`, { headers: { authorization: `Bearer ${token}` } });
}

async function pedir(url: string, init: RequestInit): Promise<Retorno> {
  try {
    const resposta = await fetch(url, init);
    const json: unknown = await resposta.json().catch(() => null);
    const corpo = json && typeof json === "object" ? (json as Record<string, unknown>) : {};
    return { status: resposta.status, corpo };
  } catch {
    return { status: 0, corpo: {} };
  }
}

function mensagemDe({ corpo }: Retorno): string | null {
  return typeof corpo.mensagem === "string" ? corpo.mensagem : null;
}
