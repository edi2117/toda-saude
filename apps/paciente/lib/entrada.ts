export type CorpoEntrada = {
  papel?: string;
  mensagem?: string;
};

export type DecisaoEntrada = {
  destino: "/" | null;
  mensagem: string | null;
  encerrarSessao: boolean;
};

export function decidirEntrada(status: number, corpo: CorpoEntrada): DecisaoEntrada {
  if (status === 200 && corpo.papel === "cidadao") {
    return { destino: "/", mensagem: null, encerrarSessao: false };
  }
  if (status === 200) {
    return {
      destino: null,
      mensagem: "Esta entrada não é do app do paciente.",
      encerrarSessao: true,
    };
  }
  return { destino: null, mensagem: corpo.mensagem ?? null, encerrarSessao: false };
}
