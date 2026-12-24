import { pedir } from "./profissionais";

export type PedidoSenha = {
  id: string;
  profissionalId: string;
  nome: string;
  email: string;
  unidade: string;
  clienteNome: string;
  situacao: "aberto" | "aprovado" | "suspeito" | "concluido";
  abertoEm: string;
  ultimoPedidoEm: string;
  vezes: number;
  primeiraOrigem: string | null;
  ultimaOrigem: string | null;
  conferencia: string | null;
  decididoPor: string | null;
  decididoEm: string | null;
  concluidoEm: string | null;
  pediuDeNovo: boolean;
  senhaIncerta: boolean;
  suspeitosAntes: number;
};

export function listarPedidosSenha(base: string, token: string) {
  return pedir<{ aguardando: number; pedidos: PedidoSenha[] }>(base, "/pedidos-senha", token);
}

export function aprovarPedidoSenha(base: string, token: string, id: string, conferencia: string) {
  return pedir<{ senhaTemporaria: string }>(
    base,
    `/pedidos-senha/${encodeURIComponent(id)}/aprovar`,
    token,
    { method: "POST", corpo: { conferencia } },
  );
}

export function marcarPedidoSuspeito(base: string, token: string, id: string) {
  return pedir<{ situacao: "suspeito" }>(
    base,
    `/pedidos-senha/${encodeURIComponent(id)}/suspeito`,
    token,
    { method: "POST" },
  );
}
