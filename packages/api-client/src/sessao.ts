function url(base: string, caminho: string): string {
  return `${base.replace(/\/$/, "")}${caminho}`;
}

export function entrar(base: string, email: string, senha: string): Promise<Response> {
  return fetch(url(base, "/v1/sessao"), {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, senha }),
  });
}

export function sair(base: string): Promise<Response> {
  return fetch(url(base, "/v1/sessao"), {
    method: "DELETE",
    credentials: "include",
  });
}
