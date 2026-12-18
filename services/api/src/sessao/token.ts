import { papelParaPerfil } from "../auth/perfil-mapper.ts";

const PAPEIS = new Set([
  "cidadao",
  "medicina",
  "enfermagem",
  "odontologia",
  "apoio",
  "gestao",
  "vigilancia",
  "gestao_unidade",
]);

export type TokenPedido =
  | { ok: true; accessToken: string; expiresIn: number; papel: string | null }
  | { ok: false; erro: "credenciais" | "autenticacao" };

export async function pedirToken(
  login: string,
  senha: string,
): Promise<TokenPedido> {
  const base = (process.env.AUTENTICACAO_URL ?? "http://autenticacao:4020").replace(/\/$/, "");
  let resposta: globalThis.Response;
  try {
    resposta = await fetch(`${base}/v1/sessoes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ login, senha }),
    });
  } catch {
    return { ok: false, erro: "autenticacao" };
  }
  if (resposta.status === 400 || resposta.status === 401 || resposta.status === 403) {
    return { ok: false, erro: "credenciais" };
  }
  if (!resposta.ok) {
    return { ok: false, erro: "autenticacao" };
  }
  const json = (await resposta.json().catch(() => null)) as {
    token?: unknown;
    papel?: unknown;
    expiraEm?: unknown;
  } | null;
  if (!json || typeof json.token !== "string" || typeof json.expiraEm !== "string") {
    return { ok: false, erro: "autenticacao" };
  }
  const expiresIn = Math.floor((Date.parse(json.expiraEm) - Date.now()) / 1000);
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
    return { ok: false, erro: "autenticacao" };
  }
  const papel = typeof json.papel === "string" && PAPEIS.has(json.papel) ? json.papel : null;
  return { ok: true, accessToken: json.token, expiresIn, papel };
}

export function papelCorresponde(papel: string, tipoLegado: string): boolean {
  if (!papel) return false;
  const perfilDoPapel = papelParaPerfil(papel);
  const perfilDoTipo = tipoLegado === "cidadao" ? "paciente"
    : tipoLegado === "administrador" ? "admin"
    : "profissional";
  return perfilDoPapel === perfilDoTipo;
}
