import { urlDaApiPublica } from "./acesso";
import { guardarToken, guardarUsuario, lerToken, lerUsuario, type UsuarioSessao } from "./sessao";

export function urlDaAutenticacao() {
  return process.env.NEXT_PUBLIC_AUTENTICACAO_URL ?? "http://localhost:4020";
}

export function urlEsqueciSenha() {
  return "/entrar/esqueci";
}

export async function autenticar(login: string, senha: string) {
  let resposta: Response;
  try {
    resposta = await fetch(`${urlDaAutenticacao()}/v1/sessoes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ login, senha }),
    });
  } catch {
    return false;
  }
  if (!resposta.ok) return false;
  const json = (await resposta.json()) as {
    token?: unknown;
    papel?: unknown;
    nome?: unknown;
    email?: unknown;
  };
  if (typeof json.token !== "string" || json.papel !== "gestao") return false;
  guardarToken(json.token);
  guardarUsuario({
    nome: typeof json.nome === "string" ? json.nome : "",
    email: typeof json.email === "string" ? json.email : "",
    papel: "gestao",
    tipo: "",
    situacao: "",
  });
  guardarUsuario(await usuarioDaSessao(json.token));
  return true;
}

export async function redefinirSenha(login: string, senha: string) {
  let resposta: Response;
  try {
    resposta = await fetch(`${urlDaAutenticacao()}/v1/senha/redefinir`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ login, senha }),
    });
  } catch {
    return false;
  }
  return resposta.ok;
}

export async function garantirUsuarioDaSessao(): Promise<UsuarioSessao | null> {
  const ja = lerUsuario();
  if (ja && (ja.nome || ja.email)) return ja;
  const token = lerToken();
  if (!token) return null;
  const usuario = await usuarioDaSessao(token);
  if (!usuario.nome && !usuario.email) return null;
  guardarUsuario(usuario);
  return usuario;
}

async function usuarioDaSessao(token: string): Promise<UsuarioSessao> {
  const usuario: UsuarioSessao = {
    nome: lerUsuario()?.nome ?? "",
    email: lerUsuario()?.email ?? "",
    papel: "gestao",
    tipo: "",
    situacao: "",
  };
  try {
    const resposta = await fetch(`${urlDaApiPublica()}/eu`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4000),
    });
    if (!resposta.ok) return usuario;
    const corpo = (await resposta.json()) as {
      email?: unknown;
      papel?: unknown;
      tipo?: unknown;
      situacao?: unknown;
    };
    if (typeof corpo.email === "string") usuario.email = corpo.email;
    if (typeof corpo.papel === "string") usuario.papel = corpo.papel;
    if (typeof corpo.tipo === "string") usuario.tipo = corpo.tipo;
    if (typeof corpo.situacao === "string") usuario.situacao = corpo.situacao;
  } catch {
    return usuario;
  }
  return usuario;
}
