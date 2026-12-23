import { urlDaApi, type Resposta } from "./index";

export type Campanha = {
  id: string;
  titulo: string;
  subtitulo: string;
  inicio: string;
  fim: string;
  descricao: string;
  exibirNaWeb: boolean;
  temImagem: boolean;
  clienteId: string;
  clienteNome: string;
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

export function listarCampanhas(base: string, token: string) {
  return pedir<Campanha[]>(base, "/campanhas", token);
}

export function criarCampanha(base: string, token: string, formulario: FormData, clienteId?: string) {
  if (clienteId) formulario.set("clienteId", clienteId);
  return pedir<Campanha>(base, "/campanhas", token, { method: "POST", corpo: formulario });
}

export async function baixarImagemCampanha(
  base: string,
  token: string,
  id: string,
): Promise<Resposta<Blob>> {
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(base, `/campanhas/${encodeURIComponent(id)}/imagem`), {
      headers: { authorization: `Bearer ${token}` },
    });
  } catch {
    return { ok: false, status: 0, mensagem: "A API ainda não respondeu." };
  }
  if (!resposta.ok) {
    let mensagem = "A API ainda não respondeu.";
    try {
      const json = (await resposta.json()) as { mensagem?: unknown };
      if (typeof json.mensagem === "string") mensagem = json.mensagem;
    } catch {
      // corpo que não é JSON mantém a mensagem padrão
    }
    return { ok: false, status: resposta.status, mensagem };
  }
  return { ok: true, status: resposta.status, corpo: await resposta.blob() };
}
