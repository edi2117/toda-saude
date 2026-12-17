import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { dobra } from "../texto.ts";

type Cliente = Pick<PoolClient, "query">;

export async function resolverUnidade(cliente: Cliente, texto: string): Promise<string | null> {
  const achadas = await cliente.query<{ id: string }>(
    `select id from unidade where ${dobra("nome")} = ${dobra("$1::text")} limit 2`,
    [texto],
  );
  return achadas.rows.length === 1 ? achadas.rows[0].id : null;
}

export async function auditarVinculo(
  cliente: Cliente,
  vinculo: {
    autorId: string;
    profissionalId: string;
    acao: "criar" | "editar";
    anterior: string | null;
    novo: string | null;
  },
): Promise<void> {
  await cliente.query(
    `insert into auditoria (
       id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
     ) values ($1, now(), $2, 'profissional', $3, $4, 'unidadeId', $5, $6)`,
    [
      randomUUID(),
      vinculo.autorId,
      vinculo.profissionalId,
      vinculo.acao,
      vinculo.anterior,
      vinculo.novo,
    ],
  );
}
