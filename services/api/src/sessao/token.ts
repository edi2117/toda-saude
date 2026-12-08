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
  | { ok: true; accessToken: string; expiresIn: number }
  | { ok: false; erro: "credenciais" | "keycloak" };

export async function pedirToken(
  email: string,
  senha: string,
): Promise<TokenPedido> {
  const base = process.env.KEYCLOAK_URL ?? "http://keycloak:8080";
  let resposta: globalThis.Response;
  try {
    resposta = await fetch(
      `${base}/realms/todasaude/protocol/openid-connect/token`,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: "todasaude-web",
          grant_type: "password",
          username: email,
          password: senha,
        }),
      },
    );
  } catch {
    return { ok: false, erro: "keycloak" };
  }
  if (resposta.status >= 500) {
    return { ok: false, erro: "keycloak" };
  }
  if (!resposta.ok) {
    return { ok: false, erro: "credenciais" };
  }
  const json = (await resposta.json()) as {
    access_token?: unknown;
    expires_in?: unknown;
  };
  if (typeof json.access_token !== "string" || typeof json.expires_in !== "number") {
    return { ok: false, erro: "keycloak" };
  }
  return { ok: true, accessToken: json.access_token, expiresIn: json.expires_in };
}

export function papelDoToken(accessToken: string): string | null {
  const parte = accessToken.split(".")[1];
  if (!parte) {
    return null;
  }
  let json: { realm_access?: { roles?: unknown } };
  try {
    json = JSON.parse(Buffer.from(parte, "base64url").toString("utf8")) as {
      realm_access?: { roles?: unknown };
    };
  } catch {
    return null;
  }
  const roles = Array.isArray(json.realm_access?.roles) ? json.realm_access.roles : [];
  const nomes = roles.filter(
    (papel): papel is string => typeof papel === "string" && PAPEIS.has(papel),
  );
  if (nomes.length !== 1) {
    return null;
  }
  return nomes[0] ?? null;
}

export function papelCasa(papel: string, tipo: string): boolean {
  if (papel === "cidadao") {
    return tipo === "cidadao";
  }
  if (papel === "gestao") {
    return tipo === "administrador";
  }
  return tipo === "profissional";
}
