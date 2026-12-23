import { urlDaApi } from "./index";

export type UsuarioLista = {
  id: string;
  nome: string;
  email: string;
  perfil: string;
  situacao: string;
  motivoInativacao: string | null;
  inativadoEm: string | null;
  inativadoPor: string | null;
  clienteId: string | null;
  clienteNome: string | null;
};

export type RespostaCriarUsuario = {
  usuario: UsuarioLista;
  senhaTemporaria: string;
};

export type Resposta<T> =
  | { ok: true; status: number; corpo: T }
  | { ok: false; status: number; mensagem: string };

async function pedir<T>(
  base: string,
  caminho: string,
  token: string,
  init?: { method?: string; corpo?: unknown },
): Promise<Resposta<T>> {
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(base, caminho), {
      method: init?.method ?? "GET",
      headers: {
        authorization: `Bearer ${token}`,
        ...(init?.corpo !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: init?.corpo !== undefined ? JSON.stringify(init.corpo) : undefined,
    });
  } catch {
    return { ok: false, status: 0, mensagem: "A API ainda não respondeu." };
  }
  const texto = await resposta.text();
  const json = texto ? (JSON.parse(texto) as unknown) : null;
  if (!resposta.ok) {
    const mensagem =
      json && typeof json === "object" && "mensagem" in json && typeof json.mensagem === "string"
        ? json.mensagem
        : "A API ainda não respondeu.";
    return { ok: false, status: resposta.status, mensagem };
  }
  return { ok: true, status: resposta.status, corpo: json as T };
}

export function criarUsuario(base: string, token: string, corpo: unknown, clienteId?: string) {
  const envio =
    clienteId && corpo !== null && typeof corpo === "object" && !Array.isArray(corpo)
      ? { ...(corpo as Record<string, unknown>), clienteId }
      : corpo;
  return pedir<RespostaCriarUsuario>(base, "/gestao/usuarios", token, {
    method: "POST",
    corpo: envio,
  });
}

export function listarUsuarios(base: string, token: string) {
  return pedir<UsuarioLista[]>(base, "/gestao/usuarios", token);
}

export function inativarUsuario(
  base: string,
  token: string,
  id: string,
  motivo: string,
) {
  return pedir<null>(base, `/gestao/usuarios/${encodeURIComponent(id)}/inativar`, token, {
    method: "POST",
    corpo: { motivo },
  });
}
