import {
  decidirAcesso,
  decidirPorValidar,
  esquecerSessao,
  guardarSessao,
  lerToken,
  urlDaApi,
  urlDaAutenticacao,
  type Decisao,
} from "./sessao";
import { entrar, primeiraSenha } from "./textos";

export type ResultadoEntrar =
  | { tipo: "estacao" }
  | { tipo: "primeira-senha" }
  | { tipo: "erro"; mensagem: string; revogacaoPendente?: boolean };

export type ResultadoTroca =
  | { tipo: "ok" }
  | { tipo: "erro"; mensagem: string }
  | { tipo: "encerrada"; mensagem: string; revogacaoPendente: boolean }
  | { tipo: "sessaoTerminou" }
  | { tipo: "incerto"; revogacaoPendente: boolean };

type Resposta = { status: number; corpo: unknown };

const PRAZO_MS = 10_000;
// A API pode levar até 40 s na troca; o app espera mais que isso para receber o 502 dela.
const PRAZO_TROCA_MS = 45_000;

/** Devolve `true` quando a sessão comprovadamente não vale mais. Nunca lança. */
export async function revogar(token: string): Promise<boolean> {
  for (let tentativa = 0; tentativa < 2; tentativa += 1) {
    try {
      const resposta = await fetch(`${urlDaAutenticacao()}/v1/sessoes/atual`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(PRAZO_MS),
      });
      if (resposta.ok || resposta.status === 401) return true;
    } catch {
      // Rede ou prazo: vale a nova tentativa.
    }
  }
  return false;
}

export async function sairDaEstacao(): Promise<boolean> {
  const token = lerToken();
  const confirmado = token ? await revogar(token) : true;
  esquecerSessao();
  return confirmado;
}

export async function consultarAcesso(
  token: string,
  papelConta: unknown,
  contexto: "login" | "sessao",
): Promise<Decisao> {
  let validar = await validarNaApi(token);
  if (!validar) return { tipo: "indisponivel" };

  // A API também responde 401 quando a autenticação engasga; quem sabe se a sessão vale é a autenticação.
  if (validar.status === 401) {
    const sessao = await statusDaSessao(token);
    if (sessao === 200) {
      validar = await validarNaApi(token);
      if (!validar) return { tipo: "indisponivel" };
      if (validar.status === 401 && contexto === "sessao") return { tipo: "indisponivel" };
    } else if (sessao !== 401) {
      return { tipo: "indisponivel" };
    }
  }

  const decisao = decidirPorValidar(papelConta, validar);
  if (decisao) return decisao;

  const eu = await pedir(`${urlDaApi()}/eu`, { headers: { authorization: `Bearer ${token}` } });
  return decidirAcesso(papelConta, validar, eu);
}

export async function entrarComSenha(login: string, senha: string): Promise<ResultadoEntrar> {
  const resposta = await pedir(`${urlDaAutenticacao()}/v1/sessoes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ login, senha }),
  });
  if (resposta?.status === 401) return { tipo: "erro", mensagem: entrar.erroCredencial };
  if (!resposta || resposta.status < 200 || resposta.status > 299) {
    return { tipo: "erro", mensagem: entrar.erroServico };
  }
  const token = campoTexto(resposta.corpo, "token");
  if (!token) return { tipo: "erro", mensagem: entrar.erroServico };

  const decisao = await consultarAcesso(token, campoTexto(resposta.corpo, "papel"), "login");
  if (decisao.tipo === "recusar" || decisao.tipo === "indisponivel") {
    const confirmado = await revogar(token);
    return { tipo: "erro", mensagem: fraseDaRecusa(decisao), revogacaoPendente: !confirmado };
  }

  const anterior = lerToken();
  try {
    guardarSessao(token, {
      nome: campoTexto(resposta.corpo, "nome") ?? "",
      email: campoTexto(resposta.corpo, "email") ?? "",
      papel: decisao.papel,
      situacao: decisao.situacao,
      primeiraSenha: decisao.tipo === "primeira-senha",
    });
  } catch {
    // Storage bloqueado ou cheio: sem onde guardar, nenhuma sessão pode ficar viva no servidor.
    const substituiuAnterior = lerToken() === token;
    esquecerSessao(token);
    let confirmado = await revogar(token);
    if (anterior && substituiuAnterior) confirmado = (await revogar(anterior)) && confirmado;
    return { tipo: "erro", mensagem: entrar.erroServico, revogacaoPendente: !confirmado };
  }
  if (anterior && anterior !== token) await revogar(anterior);
  return { tipo: decisao.tipo };
}

export async function trocarPrimeiraSenha(senhaNova: string): Promise<ResultadoTroca> {
  const token = lerToken();
  if (!token) return { tipo: "sessaoTerminou" };

  const resposta = await pedir(
    `${urlDaApi()}/atendimento/senha`,
    {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ senhaNova }),
    },
    PRAZO_TROCA_MS,
  );

  if (resposta?.status === 200) {
    esquecerSessao();
    return { tipo: "ok" };
  }
  if (resposta?.status === 403) {
    const confirmado = await revogar(token);
    esquecerSessao();
    return {
      tipo: "encerrada",
      mensagem: campoTexto(resposta.corpo, "mensagem") ?? primeiraSenha.encerrada,
      revogacaoPendente: !confirmado,
    };
  }
  if (resposta?.status === 401) {
    if ((await statusDaSessao(token)) !== 401) {
      return { tipo: "erro", mensagem: primeiraSenha.naoSalvou };
    }
    esquecerSessao();
    return { tipo: "sessaoTerminou" };
  }
  if (resposta && resposta.status >= 400 && resposta.status < 500) {
    return {
      tipo: "erro",
      mensagem: campoTexto(resposta.corpo, "mensagem") ?? primeiraSenha.naoSalvou,
    };
  }

  const confirmado = await revogar(token);
  esquecerSessao();
  return { tipo: "incerto", revogacaoPendente: !confirmado };
}

function validarNaApi(token: string): Promise<Resposta | null> {
  return pedir(`${urlDaApi()}/v1/auth/validar`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  });
}

async function statusDaSessao(token: string): Promise<number | null> {
  const resposta = await pedir(`${urlDaAutenticacao()}/v1/sessoes/atual`, {
    headers: { authorization: `Bearer ${token}` },
  });
  return resposta?.status ?? null;
}

/** `null` quer dizer sem resposta: rede, prazo ou corpo interrompido. */
async function pedir(
  url: string,
  opcoes: RequestInit,
  prazoMs = PRAZO_MS,
): Promise<Resposta | null> {
  let status: number;
  let texto: string;
  try {
    const resposta = await fetch(url, { ...opcoes, signal: AbortSignal.timeout(prazoMs) });
    status = resposta.status;
    texto = await resposta.text();
  } catch {
    return null;
  }
  try {
    return { status, corpo: JSON.parse(texto) };
  } catch {
    return { status, corpo: null };
  }
}

function fraseDaRecusa(decisao: Extract<Decisao, { tipo: "recusar" | "indisponivel" }>): string {
  if (decisao.tipo === "indisponivel") return entrar.erroServico;
  return decisao.motivo === "inativa" ? entrar.erroInativa : entrar.erroPerfil;
}

function campoTexto(corpo: unknown, campo: string): string | null {
  if (!corpo || typeof corpo !== "object") return null;
  const valor = (corpo as Record<string, unknown>)[campo];
  return typeof valor === "string" && valor ? valor : null;
}
