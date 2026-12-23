import {
  esquecerToken,
  guardarToken,
  guardarUsuario,
  lerToken,
  lerUsuario,
  urlDaApiPublica,
  type PerfilSessao,
  type UsuarioSessao,
} from "./sessao";

export type ResultadoAutenticacao = "ok" | "primeira-senha" | "erro";
export type ResultadoTrocaSenha = { ok: true } | { ok: false; mensagem: string };

const ERRO_TROCA_SENHA = "Não foi possível atualizar a senha. Tente entrar com a senha nova.";
const PERFIS_VALIDOS = new Set<string>(["admin", "gestor"]);

export function urlDaAutenticacao() {
  return process.env.NEXT_PUBLIC_AUTENTICACAO_URL ?? "http://localhost:4020";
}

export async function autenticar(login: string, senha: string): Promise<ResultadoAutenticacao> {
  let resposta: Response;
  try {
    resposta = await fetch(`${urlDaAutenticacao()}/v1/sessoes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ login, senha }),
    });
  } catch {
    return "erro";
  }
  if (!resposta.ok) return "erro";
  const json = (await resposta.json()) as {
    token?: unknown;
    papel?: unknown;
    nome?: unknown;
    email?: unknown;
  };
  if (
    typeof json.token !== "string" ||
    (json.papel !== "gestao" && json.papel !== "gestao_unidade")
  ) {
    return "erro";
  }

  guardarToken(json.token);
  const base: UsuarioSessao = {
    nome: typeof json.nome === "string" ? json.nome : "",
    email: typeof json.email === "string" ? json.email : "",
    papel: json.papel,
    tipo: "",
    situacao: "",
    perfil: "",
    clienteId: null,
    clienteNome: null,
  };

  const sessao = await carregarSessao(json.token, base);
  if (!sessao) {
    esquecerToken();
    return "erro";
  }

  guardarUsuario(sessao.usuario);
  return sessao.acoesRequeridas.includes("UPDATE_PASSWORD") ? "primeira-senha" : "ok";
}

export async function trocarPrimeiraSenha(senhaNova: string): Promise<ResultadoTrocaSenha> {
  const token = lerToken();
  if (!token) {
    return { ok: false, mensagem: "Sessão inválida." };
  }
  let resposta: Response;
  try {
    resposta = await fetch(`${urlDaApiPublica()}/gestao/senha`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ senhaNova }),
    });
  } catch {
    return { ok: false, mensagem: ERRO_TROCA_SENHA };
  }
  if (resposta.ok) {
    return { ok: true };
  }
  if (resposta.status === 400 || resposta.status === 401 || resposta.status === 403) {
    try {
      const corpo = (await resposta.json()) as { mensagem?: unknown };
      if (typeof corpo.mensagem === "string" && corpo.mensagem.trim()) {
        return { ok: false, mensagem: corpo.mensagem };
      }
    } catch {
      // cai na mensagem padrão abaixo
    }
  }
  return { ok: false, mensagem: ERRO_TROCA_SENHA };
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
  if (ja && ja.perfil && (ja.nome || ja.email)) return ja;
  const token = lerToken();
  if (!token) return null;
  const sessao = await carregarSessao(token, ja ?? undefined);
  if (!sessao || (!sessao.usuario.nome && !sessao.usuario.email)) return null;
  guardarUsuario(sessao.usuario);
  return sessao.usuario;
}

async function carregarSessao(
  token: string,
  inicial?: UsuarioSessao,
): Promise<{ usuario: UsuarioSessao; acoesRequeridas: string[] } | null> {
  const guardado = inicial ?? lerUsuario();
  const usuario: UsuarioSessao = {
    nome: guardado?.nome ?? "",
    email: guardado?.email ?? "",
    papel: guardado?.papel ?? "",
    tipo: guardado?.tipo ?? "",
    situacao: guardado?.situacao ?? "",
    perfil: guardado?.perfil ?? "",
    clienteId: guardado?.clienteId ?? null,
    clienteNome: guardado?.clienteNome ?? null,
  };

  try {
    const respostaEu = await fetch(`${urlDaApiPublica()}/eu`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4000),
    });
    if (!respostaEu.ok) return null;
    const corpoEu = (await respostaEu.json()) as {
      email?: unknown;
      papel?: unknown;
      tipo?: unknown;
      situacao?: unknown;
    };
    if (typeof corpoEu.email === "string") usuario.email = corpoEu.email;
    if (typeof corpoEu.papel === "string") usuario.papel = corpoEu.papel;
    if (typeof corpoEu.tipo === "string") usuario.tipo = corpoEu.tipo;
    if (typeof corpoEu.situacao === "string") usuario.situacao = corpoEu.situacao;

    const respostaValidar = await fetch(`${urlDaApiPublica()}/v1/auth/validar`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4000),
    });
    if (!respostaValidar.ok) return null;
    const corpoValidar = (await respostaValidar.json()) as {
      perfil?: unknown;
      situacao?: unknown;
      acoesRequeridas?: unknown;
      clienteId?: unknown;
      clienteNome?: unknown;
    };
    if (typeof corpoValidar.perfil === "string" && PERFIS_VALIDOS.has(corpoValidar.perfil)) {
      usuario.perfil = corpoValidar.perfil as PerfilSessao;
    } else {
      return null;
    }
    if (typeof corpoValidar.situacao === "string") usuario.situacao = corpoValidar.situacao;
    if (usuario.situacao !== "ativo") {
      return null;
    }
    usuario.clienteId = typeof corpoValidar.clienteId === "string" ? corpoValidar.clienteId : null;
    usuario.clienteNome =
      typeof corpoValidar.clienteNome === "string" ? corpoValidar.clienteNome : null;

    const acoesRequeridas = Array.isArray(corpoValidar.acoesRequeridas)
      ? corpoValidar.acoesRequeridas.filter((item): item is string => typeof item === "string")
      : [];

    return { usuario, acoesRequeridas };
  } catch {
    return null;
  }
}
