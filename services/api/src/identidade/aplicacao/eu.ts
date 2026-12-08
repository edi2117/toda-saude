import { ErroHttp } from "../../compartilhado/erro.ts";
import type { Dependencias } from "../../compartilhado/dependencias.ts";
import { abrirSessao } from "./sessao.ts";

export async function lerEu(autorizacao: string | undefined, deps: Dependencias) {
  const sessao = await abrirSessao(autorizacao, deps);
  const ficha = await deps.usuarios.buscarProfissional(sessao.usuarioId);
  let situacao = sessao.situacao;

  if (situacao === "convite_pendente") {
    let acoes: string[];
    try {
      acoes = await deps.portas.lerAcoesRequeridas(sessao.keycloakId);
    } catch (erro) {
      if (erro instanceof ErroHttp) throw erro;
      throw new ErroHttp(502, "Não foi possível confirmar o login.");
    }
    if (!acoes.includes("UPDATE_PASSWORD")) {
      const mudou = await deps.usuarios.ativarSeConvitePendente(sessao.usuarioId);
      if (mudou) {
        situacao = "ativo";
        if (ficha) {
          await deps.usuarios.auditar({
            autorId: sessao.usuarioId,
            fichaId: ficha.id,
            acao: "editar",
            campo: "situacao",
            anterior: "convite_pendente",
            novo: "ativo",
          });
        }
      }
    }
  }

  return {
    tipo: sessao.tipo,
    email: sessao.email,
    situacao,
    papel: ficha?.papel ?? (sessao.papeis.includes("gestao") ? "gestao" : (sessao.papeis[0] ?? "")),
  };
}
