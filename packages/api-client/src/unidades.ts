import { urlDaApi, type Resposta } from "./index";

export type Unidade = {
  id: string;
  nome: string;
  endereco: string;
  telefone: string;
  email: string;
  horarioDeFuncionamento: string;
  responsavel: string | null;
  fotoChave: string | null;
  clienteId: string;
  clienteNome: string;
  criadoEm: string;
};

async function pedir<T>(
  base: string,
  caminho: string,
  token: string,
  init?: { method?: string; corpo?: FormData },
): Promise<Resposta<T>> {
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(base, caminho), {
      method: init?.method ?? "GET",
      headers: { authorization: `Bearer ${token}` },
      body: init?.corpo,
    });
  } catch {
    return { ok: false, status: 0, mensagem: "A API ainda não respondeu." };
  }
  let json: unknown;
  try {
    const texto = await resposta.text();
    json = texto ? (JSON.parse(texto) as unknown) : null;
  } catch {
    return { ok: false, status: resposta.status, mensagem: "A API ainda não respondeu." };
  }
  if (!resposta.ok) {
    const mensagem =
      json && typeof json === "object" && "mensagem" in json && typeof json.mensagem === "string"
        ? json.mensagem
        : "A API ainda não respondeu.";
    return { ok: false, status: resposta.status, mensagem };
  }
  return { ok: true, status: resposta.status, corpo: json as T };
}

export function listarUnidades(base: string, token: string, q?: string) {
  const termo = q?.trim() ?? "";
  const caminho = termo ? `/unidades?q=${encodeURIComponent(termo)}` : "/unidades";
  return pedir<Unidade[]>(base, caminho, token);
}

export function criarUnidade(base: string, token: string, formulario: FormData, clienteId?: string) {
  if (clienteId) formulario.set("clienteId", clienteId);
  return pedir<Unidade>(base, "/unidades", token, { method: "POST", corpo: formulario });
}

export function obterUnidade(base: string, token: string, id: string) {
  return pedir<Unidade>(base, `/unidades/${encodeURIComponent(id)}`, token);
}

export function atualizarUnidade(base: string, token: string, id: string, formulario: FormData) {
  return pedir<Unidade>(base, `/unidades/${encodeURIComponent(id)}`, token, {
    method: "PATCH",
    corpo: formulario,
  });
}

export async function baixarFotoUnidade(
  base: string,
  token: string,
  id: string,
): Promise<Resposta<Blob>> {
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(base, `/unidades/${encodeURIComponent(id)}/foto`), {
      headers: { authorization: `Bearer ${token}` },
    });
  } catch {
    return { ok: false, status: 0, mensagem: "Não foi possível carregar a foto." };
  }
  if (!resposta.ok) {
    return {
      ok: false,
      status: resposta.status,
      mensagem: resposta.status === 404 ? "Foto não encontrada." : "Não foi possível carregar a foto.",
    };
  }
  return { ok: true, status: resposta.status, corpo: await resposta.blob() };
}
