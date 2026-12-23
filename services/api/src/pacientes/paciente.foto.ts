import { randomUUID } from "node:crypto";
import { BadRequestException, PayloadTooLargeException } from "@nestjs/common";
import { ErroHttp } from "../auth/erro.ts";
import {
  type AtorGestao,
  type Dependencias,
  escopoDoCliente,
  exigirGestaoLocal,
} from "../auth/guard.ts";
import type { PortasArquivo } from "./paciente.arquivos.ts";
import { obterPaciente, type Paciente } from "./paciente.service.ts";

/** Limite do paciente (critério do card): acima dos 2 MB do profissional. */
export const LIMITE_FOTO_PACIENTE = 5_000_000;
const SEM_PERMISSAO = "Sem permissão para gerenciar pacientes.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function mensagemDeFotoPaciente(erro: unknown): string | undefined {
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

async function gravarAuditoriaFoto(
  pool: Dependencias["pool"],
  autorId: string,
  fichaId: string,
  anterior: string | null,
  novo: string | null,
): Promise<void> {
  await pool.query(
    `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo)
     values ($1, now(), $2, 'paciente', $3, 'editar', 'foto_chave', $4, $5)`,
    [randomUUID(), autorId, fichaId, anterior, novo],
  );
}

export async function guardarFotoPaciente(
  pedido: { autorizacao?: string; ator?: AtorGestao; id: string; arquivo?: ArquivoRecebido },
  deps: Dependencias,
  arquivos: PortasArquivo,
): Promise<Paciente> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps, SEM_PERMISSAO));
  if (!UUID.test(pedido.id)) throw new ErroHttp(404, "Paciente não encontrado.");

  const valoresCheck: unknown[] = [pedido.id];
  const escopoCheck = escopoDoCliente(ator, "paciente", valoresCheck);
  const whereCheck = escopoCheck ? `id = $1 and ${escopoCheck}` : "id = $1";
  const existe = await deps.pool.query(
    `select id from paciente where ${whereCheck}`,
    valoresCheck,
  );
  if (!existe.rows[0]) throw new ErroHttp(404, "Paciente não encontrado.");

  const bytes = pedido.arquivo?.buffer;
  if (!bytes || bytes.length < 1 || bytes.length > LIMITE_FOTO_PACIENTE) {
    throw new ErroHttp(400, "Foto inválida.");
  }
  const imagem = tipoDaImagem(bytes);
  if (!imagem) throw new ErroHttp(400, "Foto inválida.");

  const chave = `paciente/${pedido.id}/${randomUUID()}.${imagem.ext}`;
  try {
    await arquivos.guardar({ chave, bytes, tipo: imagem.tipo });
  } catch (erro) {
    console.error(`foto do paciente: guardar falhou (${chave}): ${descartar(erro)}`);
    throw new ErroHttp(503, "Não foi possível guardar a foto.");
  }

  async function apagarNova() {
    try {
      await arquivos.apagar({ chave });
    } catch (erro) {
      console.error(`foto do paciente: apagar falhou (${chave}): ${descartar(erro)}`);
    }
  }

  const cliente = await deps.pool.connect();
  let anterior: string | null = null;
  try {
    await cliente.query("begin");
    const valoresSel: unknown[] = [pedido.id];
    const escopoSel = escopoDoCliente(ator, "paciente", valoresSel);
    const whereSel = escopoSel ? `id = $1 and ${escopoSel}` : "id = $1";
    const atual = await cliente.query<{ foto_chave: string | null }>(
      `select foto_chave from paciente where ${whereSel} for update`,
      valoresSel,
    );
    if (!atual.rows[0]) {
      await cliente.query("rollback");
      await apagarNova();
      throw new ErroHttp(404, "Paciente não encontrado.");
    }
    anterior = atual.rows[0].foto_chave;
    const valoresUpd: unknown[] = [chave, pedido.id];
    const escopoUpd = escopoDoCliente(ator, "paciente", valoresUpd);
    const whereUpd = escopoUpd ? `id = $2 and ${escopoUpd}` : "id = $2";
    const upd = await cliente.query(
      `update paciente set foto_chave = $1 where ${whereUpd}`,
      valoresUpd,
    );
    if (upd.rowCount !== 1) {
      await cliente.query("rollback");
      await apagarNova();
      throw new ErroHttp(404, "Paciente não encontrado.");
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
    console.error(`foto do paciente: gravar falhou (${chave}): ${descartar(erro)}`);
    throw new ErroHttp(503, "Não foi possível guardar a foto.");
  } finally {
    cliente.release();
  }

  await gravarAuditoriaFoto(deps.pool, ator.usuarioId, pedido.id, anterior, chave);

  if (anterior && anterior !== chave) {
    try {
      await arquivos.apagar({ chave: anterior });
    } catch (erro) {
      console.error(`foto do paciente: apagar anterior falhou (${anterior}): ${descartar(erro)}`);
    }
  }
  return obterPaciente(pedido.autorizacao, pedido.id, deps, ator);
}

export async function lerFotoPaciente(
  pedido: { autorizacao?: string; ator?: AtorGestao; id: string },
  deps: Dependencias,
  arquivos: PortasArquivo,
): Promise<{ bytes: Buffer; tipo: string }> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps, SEM_PERMISSAO));
  if (!UUID.test(pedido.id)) throw new ErroHttp(404, "Paciente não encontrado.");
  const valores: unknown[] = [pedido.id];
  const escopo = escopoDoCliente(ator, "paciente", valores);
  const where = escopo ? `id = $1 and ${escopo}` : "id = $1";
  const linhas = await deps.pool.query<{ foto_chave: string | null }>(
    `select foto_chave from paciente where ${where}`,
    valores,
  );
  if (!linhas.rows[0]) throw new ErroHttp(404, "Paciente não encontrado.");
  const chave = linhas.rows[0].foto_chave;
  if (!chave) throw new ErroHttp(404, "Foto não encontrada.");
  let arquivo: { bytes: Buffer; tipo: string } | null;
  try {
    arquivo = await arquivos.obter({ chave });
  } catch (erro) {
    console.error(`foto do paciente: obter falhou (${chave}): ${descartar(erro)}`);
    throw new ErroHttp(503, "Não foi possível abrir a foto.");
  }
  if (!arquivo) throw new ErroHttp(404, "Foto não encontrada.");
  return arquivo;
}

export async function removerFotoPaciente(
  pedido: { autorizacao?: string; ator?: AtorGestao; id: string },
  deps: Dependencias,
  arquivos: PortasArquivo,
): Promise<Paciente> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps, SEM_PERMISSAO));
  if (!UUID.test(pedido.id)) throw new ErroHttp(404, "Paciente não encontrado.");

  const cliente = await deps.pool.connect();
  let anterior: string | null = null;
  try {
    await cliente.query("begin");
    const valoresSel: unknown[] = [pedido.id];
    const escopoSel = escopoDoCliente(ator, "paciente", valoresSel);
    const whereSel = escopoSel ? `id = $1 and ${escopoSel}` : "id = $1";
    const atual = await cliente.query<{ foto_chave: string | null }>(
      `select foto_chave from paciente where ${whereSel} for update`,
      valoresSel,
    );
    if (!atual.rows[0]) {
      await cliente.query("rollback");
      throw new ErroHttp(404, "Paciente não encontrado.");
    }
    anterior = atual.rows[0].foto_chave;
    if (anterior) {
      const valoresUpd: unknown[] = [pedido.id];
      const escopoUpd = escopoDoCliente(ator, "paciente", valoresUpd);
      const whereUpd = escopoUpd ? `id = $1 and ${escopoUpd}` : "id = $1";
      const upd = await cliente.query(
        `update paciente set foto_chave = null where ${whereUpd}`,
        valoresUpd,
      );
      if (upd.rowCount !== 1) {
        await cliente.query("rollback");
        throw new ErroHttp(404, "Paciente não encontrado.");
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
    console.error(`foto do paciente: remover falhou (${pedido.id}): ${descartar(erro)}`);
    throw new ErroHttp(503, "Não foi possível remover a foto.");
  } finally {
    cliente.release();
  }

  if (anterior) {
    await gravarAuditoriaFoto(deps.pool, ator.usuarioId, pedido.id, anterior, null);
    try {
      await arquivos.apagar({ chave: anterior });
    } catch (erro) {
      console.error(`foto do paciente: apagar objeto falhou (${anterior}): ${descartar(erro)}`);
    }
  }
  return obterPaciente(pedido.autorizacao, pedido.id, deps, ator);
}
