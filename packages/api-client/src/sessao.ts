export type CorpoSessao = {
  papel?: string;
  erro?: string;
  mensagem?: string;
};

export type RespostaSessao = {
  status: number;
  corpo: CorpoSessao;
};

function urlDaSessao(base: string) {
  return `${base.replace(/\/$/, "")}/v1/sessao`;
}

export async function entrar(base: string, email: string, senha: string): Promise<RespostaSessao> {
  let resposta: Response;
  try {
    resposta = await fetch(urlDaSessao(base), {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, senha }),
    });
  } catch {
    return { status: 0, corpo: { mensagem: "A API ainda não respondeu." } };
  }
  const texto = await resposta.text();
  const corpo = (texto ? JSON.parse(texto) : {}) as CorpoSessao;
  return { status: resposta.status, corpo };
}

export async function sair(base: string): Promise<number> {
  const resposta = await fetch(urlDaSessao(base), {
    method: "DELETE",
    credentials: "include",
  });
  return resposta.status;
}
