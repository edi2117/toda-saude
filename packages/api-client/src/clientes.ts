import { urlDaApi, type Resposta } from "./index";

export type Cliente = {
  id: string;
  nome: string;
  tipo: "municipio" | "condominio" | "empresa" | "associacao";
  endereco: string | null;
  telefone: string | null;
  email: string | null;
  fotoChave: string | null;
};

async function pedir<T>(base: string, caminho: string, token: string): Promise<Resposta<T>> {
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(base, caminho), {
      method: "GET",
      headers: { authorization: `Bearer ${token}` },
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

export function listarClientes(base: string, token: string) {
  return pedir<Cliente[]>(base, "/clientes", token);
}
