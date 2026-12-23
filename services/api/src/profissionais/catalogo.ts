import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { exigirGestaoLocal, type Dependencias } from "../auth/guard.ts";
import { derivarCbo } from "./cbo.ts";

export async function tratarCatalogo(
  pedido: { caminho: string; autorizacao?: string },
  deps: Dependencias,
): Promise<unknown> {
  await exigirGestaoLocal(pedido.autorizacao, deps);

  if (pedido.caminho === "/cbos") {
    const lista = await deps.pool.query<{ codigo: string; descricao: string }>(
      "select codigo, descricao from cbo order by codigo",
    );
    return lista.rows;
  }

  const prefixo = "/cbos/";
  if (pedido.caminho.startsWith(prefixo) && !pedido.caminho.slice(prefixo.length).includes("/")) {
    const codigo = decodeURIComponent(pedido.caminho.slice(prefixo.length));
    const derivado = derivarCbo(codigo);
    if (!derivado) throw new ErroHttp(400, "CBO fora do catálogo.");
    const linha = await deps.pool.query<{ codigo: string; descricao: string }>(
      "select codigo, descricao from cbo where codigo = $1",
      [codigo],
    );
    const cbo = linha.rows[0];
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
