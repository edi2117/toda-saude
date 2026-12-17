import { urlDaApi } from "./index";

export type ResumoProfissional = {
  id: string;
  nome: string;
  email: string;
  cbo: string;
  papel: string;
  conselho: string;
  numeroConselho: string;
  ufConselho: string;
  unidade: string;
  equipe: string;
  microarea: string;
  situacao: string;
  temFoto: boolean;
};

export type FichaProfissional = ResumoProfissional & {
  cpf: string | null;
  cns: string | null;
  nascimento: string | null;
  sexo: string | null;
  cor: string | null;
  etnia: string | null;
  naturalidade: string | null;
  nacionalidade: string | null;
  escolaridade: string | null;
  telefone: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  municipio: string | null;
  uf: string | null;
  cnes: string | null;
  cnpj: string | null;
  tipoVinculo: string | null;
  cargaHoraria: number | null;
};

export type CorpoProfissional = {
  nome: string;
  email: string;
  cbo: string;
  numeroConselho: string;
  ufConselho: string;
  unidade: string;
  equipe: string;
  microarea: string;
  cpf: string;
  cns: string;
  nascimento: string;
  sexo: string;
  cor: string;
  etnia: string;
  naturalidade: string;
  nacionalidade: string;
  escolaridade: string;
  telefone: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  municipio: string;
  uf: string;
  cnes: string;
  cnpj: string;
  tipoVinculo: string;
  cargaHoraria: number | string;
};

export type CboItem = { codigo: string; descricao: string };
export type CboDerivado = CboItem & { papel: string; conselho: string };

export type Resposta<T> =
  | { ok: true; status: number; corpo: T }
  | { ok: false; status: number; mensagem: string };

export async function pedir<T>(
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
  let json: unknown = null;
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

export function listarProfissionais(base: string, token: string, busca?: string) {
  const termo = busca?.trim() ?? "";
  const caminho = termo ? `/profissionais?q=${encodeURIComponent(termo)}` : "/profissionais";
  return pedir<ResumoProfissional[]>(base, caminho, token);
}

export function obterProfissional(base: string, token: string, id: string) {
  return pedir<FichaProfissional>(base, `/profissionais/${encodeURIComponent(id)}`, token);
}

export function criarProfissional(base: string, token: string, corpo: CorpoProfissional) {
  return pedir<FichaProfissional & { senhaTemporaria: string }>(base, "/profissionais", token, {
    method: "POST",
    corpo,
  });
}

export function atualizarProfissional(base: string, token: string, id: string, corpo: CorpoProfissional) {
  return pedir<FichaProfissional>(base, `/profissionais/${encodeURIComponent(id)}`, token, {
    method: "PATCH",
    corpo,
  });
}

export function emitirSenhaTemporaria(base: string, token: string, id: string) {
  return pedir<{ senhaTemporaria: string }>(
    base,
    `/profissionais/${encodeURIComponent(id)}/senha-temporaria`,
    token,
    { method: "POST" },
  );
}

export function listarCbos(base: string, token: string) {
  return pedir<CboItem[]>(base, "/cbos", token);
}

export function obterCbo(base: string, token: string, codigo: string) {
  return pedir<CboDerivado>(base, `/cbos/${encodeURIComponent(codigo)}`, token);
}

function mensagemDaFalha(json: unknown) {
  return json && typeof json === "object" && "mensagem" in json && typeof json.mensagem === "string"
    ? json.mensagem
    : "A API ainda não respondeu.";
}

export async function enviarFotoProfissional(
  base: string,
  token: string,
  id: string,
  arquivo: File,
): Promise<Resposta<FichaProfissional>> {
  const formulario = new FormData();
  formulario.set("foto", arquivo);
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(base, `/profissionais/${encodeURIComponent(id)}/foto`), {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: formulario,
    });
  } catch {
    return { ok: false, status: 0, mensagem: "A API ainda não respondeu." };
  }
  let json: unknown = null;
  try {
    const texto = await resposta.text();
    json = texto ? (JSON.parse(texto) as unknown) : null;
  } catch {
    return { ok: false, status: resposta.status, mensagem: "A API ainda não respondeu." };
  }
  if (!resposta.ok) return { ok: false, status: resposta.status, mensagem: mensagemDaFalha(json) };
  return { ok: true, status: resposta.status, corpo: json as FichaProfissional };
}

export async function baixarFotoProfissional(
  base: string,
  token: string,
  id: string,
): Promise<Resposta<Blob>> {
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(base, `/profissionais/${encodeURIComponent(id)}/foto`), {
      headers: { authorization: `Bearer ${token}` },
    });
  } catch {
    return { ok: false, status: 0, mensagem: "A API ainda não respondeu." };
  }
  if (!resposta.ok) {
    let json: unknown = null;
    try {
      json = await resposta.json();
    } catch {
      // corpo que não é JSON mantém a mensagem padrão
    }
    return { ok: false, status: resposta.status, mensagem: mensagemDaFalha(json) };
  }
  return { ok: true, status: resposta.status, corpo: await resposta.blob() };
}

export function removerFotoProfissional(base: string, token: string, id: string) {
  return pedir<FichaProfissional>(base, `/profissionais/${encodeURIComponent(id)}/foto`, token, {
    method: "DELETE",
  });
}
