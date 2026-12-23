import { randomUUID } from "node:crypto";
import { BadRequestException, PayloadTooLargeException } from "@nestjs/common";
import { ErroHttp } from "../auth/erro.ts";
import {
  type AtorGestao,
  type Dependencias,
  escopoDoCliente,
  exigirGestaoLocal,
} from "../auth/guard.ts";
import type { PortasArquivo } from "./arquivos.ts";
import { gravarAuditoria, obterProfissional, type Ficha } from "./profissionais.service.ts";

export const LIMITE_FOTO = 2_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function mensagemDeFoto(erro: unknown): string | undefined {
  if (erro instanceof PayloadTooLargeException || erro instanceof BadRequestException) {
    return "Foto inválida.";
  }
  return undefined;
}

export type ArquivoRecebido = { buffer: Buffer };

function tipoDaImagem(bytes: Buffer): { tipo: string; ext: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { tipo: "image/jpeg", ext: "jpg" };
  }
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { tipo: "image/png", ext: "png" };
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return { tipo: "image/webp", ext: "webp" };
  }
  return null;
}

function descartar(erro: unknown): string {
  const falha = erro as { message?: string } | null | undefined;
  return falha?.message ?? "sem detalhe";
}

export async function guardarFotoProfissional(
  pedido: { autorizacao?: string; ator?: AtorGestao; id: string; arquivo?: ArquivoRecebido },
  deps: Dependencias,
  arquivos: PortasArquivo,
): Promise<Ficha> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps));
  if (!UUID.test(pedido.id)) throw new ErroHttp(404, "Profissional não encontrado.");

  const valoresCheck: unknown[] = [pedido.id];
  const escopoCheck = escopoDoCliente(ator, "profissional", valoresCheck);
  const whereCheck = escopoCheck ? `id = $1 and ${escopoCheck}` : "id = $1";
  const existe = await deps.pool.query(
    `select id from profissional where ${whereCheck}`,
    valoresCheck,
  );
  if (!existe.rows[0]) throw new ErroHttp(404, "Profissional não encontrado.");

  const bytes = pedido.arquivo?.buffer;
  if (!bytes || bytes.length < 1 || bytes.length > LIMITE_FOTO) {
    throw new ErroHttp(400, "Foto inválida.");
  }
  const imagem = tipoDaImagem(bytes);
  if (!imagem) throw new ErroHttp(400, "Foto inválida.");

  const chave = `profissional/${pedido.id}/${randomUUID()}.${imagem.ext}`;
  try {
    await arquivos.guardar({ chave, bytes, tipo: imagem.tipo });
  } catch (erro) {
    console.error(`foto do profissional: guardar falhou (${chave}): ${descartar(erro)}`);
    throw new ErroHttp(503, "Não foi possível guardar a foto.");
  }

  async function apagarNova() {
    try {
      await arquivos.apagar({ chave });
    } catch (erro) {
      console.error(`foto do profissional: apagar falhou (${chave}): ${descartar(erro)}`);
    }
  }

  const cliente = await deps.pool.connect();
  let anterior: string | null = null;
  try {
    await cliente.query("begin");
    const valoresSel: unknown[] = [pedido.id];
    const escopoSel = escopoDoCliente(ator, "profissional", valoresSel);
    const whereSel = escopoSel ? `id = $1 and ${escopoSel}` : "id = $1";
    const atual = await cliente.query<{ foto_chave: string | null }>(
      `select foto_chave from profissional where ${whereSel} for update`,
      valoresSel,
    );
    if (!atual.rows[0]) {
      await cliente.query("rollback");
      await apagarNova();
      throw new ErroHttp(404, "Profissional não encontrado.");
    }
    anterior = atual.rows[0].foto_chave;
    const valoresUpd: unknown[] = [chave, pedido.id];
    const escopoUpd = escopoDoCliente(ator, "profissional", valoresUpd);
    const whereUpd = escopoUpd ? `id = $2 and ${escopoUpd}` : "id = $2";
    const upd = await cliente.query(
      `update profissional set foto_chave = $1 where ${whereUpd}`,
      valoresUpd,
    );
    if (upd.rowCount !== 1) {
      await cliente.query("rollback");
      await apagarNova();
      throw new ErroHttp(404, "Profissional não encontrado.");
    }
    await cliente.query("commit");
  } catch (erro) {
    if (erro instanceof ErroHttp) throw erro;
    try {
      await cliente.query("rollback");
    } catch {
      // a transação já foi desfeita
    }
    await apagarNova();
    console.error(`foto do profissional: gravar falhou (${chave}): ${descartar(erro)}`);
    throw new ErroHttp(503, "Não foi possível guardar a foto.");
  } finally {
    cliente.release();
  }

  await gravarAuditoria(deps.pool, ator.usuarioId, pedido.id, "foto_chave", anterior, chave);

  if (anterior && anterior !== chave) {
    try {
      await arquivos.apagar({ chave: anterior });
    } catch (erro) {
      console.error(`foto do profissional: apagar anterior falhou (${anterior}): ${descartar(erro)}`);
    }
  }
  return obterProfissional(pedido.autorizacao, pedido.id, deps, ator);
}

export async function lerFotoProfissional(
  pedido: { autorizacao?: string; ator?: AtorGestao; id: string },
  deps: Dependencias,
  arquivos: PortasArquivo,
): Promise<{ bytes: Buffer; tipo: string }> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps));
  if (!UUID.test(pedido.id)) throw new ErroHttp(404, "Profissional não encontrado.");
  const valores: unknown[] = [pedido.id];
  const escopo = escopoDoCliente(ator, "profissional", valores);
  const where = escopo ? `id = $1 and ${escopo}` : "id = $1";
  const linhas = await deps.pool.query<{ foto_chave: string | null }>(
    `select foto_chave from profissional where ${where}`,
    valores,
  );
  if (!linhas.rows[0]) throw new ErroHttp(404, "Profissional não encontrado.");
  const chave = linhas.rows[0].foto_chave;
  if (!chave) throw new ErroHttp(404, "Foto não encontrada.");
  let arquivo: { bytes: Buffer; tipo: string } | null;
  try {
    arquivo = await arquivos.obter({ chave });
  } catch (erro) {
    console.error(`foto do profissional: obter falhou (${chave}): ${descartar(erro)}`);
    throw new ErroHttp(503, "Não foi possível abrir a foto.");
  }
  if (!arquivo) throw new ErroHttp(404, "Foto não encontrada.");
  return arquivo;
}

export async function removerFotoProfissional(
  pedido: { autorizacao?: string; ator?: AtorGestao; id: string },
  deps: Dependencias,
  arquivos: PortasArquivo,
): Promise<Ficha> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps));
  if (!UUID.test(pedido.id)) throw new ErroHttp(404, "Profissional não encontrado.");

  const cliente = await deps.pool.connect();
  let anterior: string | null = null;
  try {
    await cliente.query("begin");
    const valoresSel: unknown[] = [pedido.id];
    const escopoSel = escopoDoCliente(ator, "profissional", valoresSel);
    const whereSel = escopoSel ? `id = $1 and ${escopoSel}` : "id = $1";
    const atual = await cliente.query<{ foto_chave: string | null }>(
      `select foto_chave from profissional where ${whereSel} for update`,
      valoresSel,
    );
    if (!atual.rows[0]) {
      await cliente.query("rollback");
      throw new ErroHttp(404, "Profissional não encontrado.");
    }
    anterior = atual.rows[0].foto_chave;
    if (anterior) {
      const valoresUpd: unknown[] = [pedido.id];
      const escopoUpd = escopoDoCliente(ator, "profissional", valoresUpd);
      const whereUpd = escopoUpd ? `id = $1 and ${escopoUpd}` : "id = $1";
      const upd = await cliente.query(
        `update profissional set foto_chave = null where ${whereUpd}`,
        valoresUpd,
      );
      if (upd.rowCount !== 1) {
        await cliente.query("rollback");
        throw new ErroHttp(404, "Profissional não encontrado.");
      }
    }
    await cliente.query("commit");
  } catch (erro) {
    if (erro instanceof ErroHttp) throw erro;
    try {
      await cliente.query("rollback");
    } catch {
      // a transação já foi desfeita
    }
    console.error(`foto do profissional: remover falhou (${pedido.id}): ${descartar(erro)}`);
    throw new ErroHttp(503, "Não foi possível remover a foto.");
  } finally {
    cliente.release();
  }

  if (anterior) {
    await gravarAuditoria(deps.pool, ator.usuarioId, pedido.id, "foto_chave", anterior, null);
    try {
      await arquivos.apagar({ chave: anterior });
    } catch (erro) {
      console.error(`foto do profissional: apagar objeto falhou (${anterior}): ${descartar(erro)}`);
    }
  }
  return obterProfissional(pedido.autorizacao, pedido.id, deps, ator);
}
