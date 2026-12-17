const CHAVE = "todasaude.atendimento.token";

export function lerToken(): string | null {
  return sessionStorage.getItem(CHAVE);
}

export function guardarToken(token: string) {
  sessionStorage.setItem(CHAVE, token);
}

export function esquecerToken() {
  sessionStorage.removeItem(CHAVE);
}

export function urlDaApi() {
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";
}

export function urlDaAutenticacao() {
  return process.env.NEXT_PUBLIC_AUTENTICACAO_URL ?? "http://localhost:4020";
}

export async function sair(token: string): Promise<void> {
  try {
    await fetch(`${urlDaAutenticacao()}/v1/sessoes/atual`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${token}` },
    });
  } catch {
    // sem resposta, a sessão expira no servidor; a estação esquece o token do mesmo jeito
  } finally {
    esquecerToken();
  }
}

// A API também responde 401 quando a autenticação está fora; só o 401 dela encerra a sessão.
export async function sessaoAcabou(token: string): Promise<boolean> {
  try {
    const resposta = await fetch(`${urlDaAutenticacao()}/v1/sessoes/atual`, {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    return resposta.status === 401;
  } catch {
    return false;
  }
}
