import { guardarToken } from "./sessao";

const CLIENTE = "todasaude-web";

export function urlEsqueciSenha(keycloakUrl: string) {
  const base = keycloakUrl.replace(/\/$/, "");
  return `${base}/realms/todasaude/login-actions/reset-credentials?client_id=${CLIENTE}`;
}

export async function autenticar(keycloakUrl: string, login: string, senha: string) {
  const corpo = new URLSearchParams({
    grant_type: "password",
    client_id: CLIENTE,
    username: login,
    password: senha,
    scope: "openid",
  });
  let resposta: Response;
  try {
    resposta = await fetch(
      `${keycloakUrl.replace(/\/$/, "")}/realms/todasaude/protocol/openid-connect/token`,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: corpo,
      },
    );
  } catch {
    return false;
  }
  if (!resposta.ok) return false;
  const json = (await resposta.json()) as { access_token?: unknown };
  const token = json.access_token;
  if (typeof token !== "string" || !papelGestao(token)) return false;
  guardarToken(token);
  return true;
}

function papelGestao(token: string) {
  const parte = token.split(".")[1];
  if (!parte) return false;
  try {
    const padded =
      parte.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (parte.length % 4)) % 4);
    const json = JSON.parse(atob(padded)) as { realm_access?: { roles?: unknown } };
    const papeis = json.realm_access?.roles;
    return Array.isArray(papeis) && papeis.includes("gestao");
  } catch {
    return false;
  }
}
