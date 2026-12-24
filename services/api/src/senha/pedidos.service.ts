import { randomUUID } from "node:crypto";
import { setTimeout as esperar } from "node:timers/promises";
import { Logger } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { normalizarOrigem } from "../origem.ts";

const logger = new Logger("PedidosSenha");

export const MENSAGEM_PEDIDO =
  "Se o e-mail for de um profissional ativo, o pedido foi registrado. Procure a gestão responsável pela sua unidade, com documento com foto, para receber a senha nova.";
export const MENSAGEM_LIMITE = "Muitas tentativas. Tente de novo em alguns minutos.";
export const MENSAGEM_SEM_EMAIL = "Informe o e-mail.";

const TRAVA_ORIGEM = 915040;
const LIMITE_TENTATIVAS = 5;
const TRAVA_INDISPONIVEL = "55P03";

export async function pedirNovaSenha(
  pedido: { corpo: { email?: unknown } | undefined; ip: string | undefined },
  deps: { pool: Pool },
  opcoes: { minimoMs: number } = { minimoMs: 500 },
): Promise<{ mensagem: string }> {
  const recebido = pedido.corpo?.email;
  const email = typeof recebido === "string" ? recebido.trim().toLowerCase() : "";
  if (!email || email.length > 254) throw new ErroHttp(400, MENSAGEM_SEM_EMAIL);

  const inicio = performance.now();
  try {
    await registrarTentativa(email, normalizarOrigem(pedido.ip), deps.pool);
    return { mensagem: MENSAGEM_PEDIDO };
  } finally {
    // Sucesso, limite e erro levam o mesmo tempo mínimo, já sem conexão do pool na mão.
    const falta = opcoes.minimoMs - (performance.now() - inicio);
    if (falta > 0) await esperar(Math.ceil(falta));
  }
}

async function registrarTentativa(email: string, origem: string, pool: Pool): Promise<void> {
  const cliente = await pool.connect();
  try {
    await cliente.query("begin");
    await cliente.query("set local lock_timeout = '200ms'");
    const trava = await cliente.query<{ livre: boolean }>(
      "select pg_try_advisory_xact_lock($1, hashtext($2)) as livre",
      [TRAVA_ORIGEM, origem],
    );
    if (!trava.rows[0]?.livre) throw new ErroHttp(429, MENSAGEM_LIMITE);

    const recentes = await cliente.query<{ total: number }>(
      `select count(*)::int as total from tentativa_senha
       where origem = $1 and quando > now() - interval '15 minutes'`,
      [origem],
    );
    if ((recentes.rows[0]?.total ?? 0) >= LIMITE_TENTATIVAS) {
      logger.warn({ evento: "limite_pedido_senha" });
      throw new ErroHttp(429, MENSAGEM_LIMITE);
    }
    await cliente.query("insert into tentativa_senha (id, origem) values ($1, $2)", [
      randomUUID(),
      origem,
    ]);

    await limparVencidos(cliente);
    await abrirOuSomarPedido(cliente, email, origem);
    await cliente.query("commit");
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // a transação já foi desfeita ou nem chegou a abrir
    }
    throw erro;
  } finally {
    cliente.release();
  }
}

/** Em lotes e com `skip locked`, para um pedido nunca esperar a limpeza de outro. */
async function limparVencidos(cliente: PoolClient): Promise<void> {
  await cliente.query(
    `delete from tentativa_senha where id in (
       select id from tentativa_senha
       where quando < now() - interval '1 day'
       limit 500 for update skip locked)`,
  );
  await cliente.query(
    `update pedido_senha set primeira_origem = null, ultima_origem = null where id in (
       select id from pedido_senha
       where ultimo_pedido_em < now() - interval '90 days'
         and (primeira_origem is not null or ultima_origem is not null)
       limit 500 for update skip locked)`,
  );
}

async function abrirOuSomarPedido(
  cliente: PoolClient,
  email: string,
  origem: string,
): Promise<void> {
  await cliente.query("savepoint pedido");
  const achado = await cliente.query<{ id: string }>(
    `select u.id from usuario u
     join profissional p on p.usuario_id = u.id
     where lower(u.email) = $1 and u.perfil = 'profissional' and u.situacao = 'ativo'`,
    [email],
  );
  const usuarioId = achado.rows[0]?.id;
  if (!usuarioId) return;

  try {
    await cliente.query(
      `insert into pedido_senha (id, usuario_id, situacao, primeira_origem, ultima_origem)
       values ($1, $2, 'aberto', $3, $3)
       on conflict (usuario_id) where situacao in ('aberto', 'aprovado')
       do update set vezes = pedido_senha.vezes + 1,
                     ultimo_pedido_em = now(),
                     ultima_origem = excluded.ultima_origem`,
      [randomUUID(), usuarioId, origem],
    );
  } catch (erro) {
    if ((erro as { code?: string }).code !== TRAVA_INDISPONIVEL) throw erro;
    // A gestão está com o pedido ou a ficha na mão. Mudar a resposta revelaria que a conta existe.
    await cliente.query("rollback to savepoint pedido");
    logger.warn({ evento: "pedido_senha_nao_registrado", usuarioId });
  }
}
