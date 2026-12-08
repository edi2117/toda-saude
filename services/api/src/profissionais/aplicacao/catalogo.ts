import type { Dependencias } from "../../compartilhado/dependencias.ts";
import { ErroHttp } from "../../compartilhado/erro.ts";
import { exigirGestao } from "../../identidade/aplicacao/sessao.ts";
import { derivarCbo } from "../dominio/cbo.ts";

export async function tratarCatalogo(
  pedido: { caminho: string; autorizacao?: string },
  deps: Dependencias,
): Promise<unknown> {
  await exigirGestao(pedido.autorizacao, deps);

  if (pedido.caminho === "/cbos") {
    return deps.profissionais.listarCbos();
  }

  const prefixo = "/cbos/";
  if (pedido.caminho.startsWith(prefixo) && !pedido.caminho.slice(prefixo.length).includes("/")) {
    const codigo = decodeURIComponent(pedido.caminho.slice(prefixo.length));
    const derivado = derivarCbo(codigo);
    if (!derivado) throw new ErroHttp(400, "CBO fora do catálogo.");
    const cbo = await deps.profissionais.buscarCbo(codigo);
    if (!cbo) throw new ErroHttp(400, "CBO fora do catálogo.");
    return {
      codigo: cbo.codigo,
      descricao: cbo.descricao,
      papel: derivado.papel,
      conselho: derivado.conselho,
    };
  }

  throw new ErroHttp(404, "Profissional não encontrado.");
}
