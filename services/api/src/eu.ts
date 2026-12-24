import { randomUUID } from "node:crypto";
import { Logger } from "@nestjs/common";
import { ErroHttp } from "./auth/erro.ts";
import { abrirSessao, type Dependencias } from "./auth/guard.ts";

const logger = new Logger("Eu");

export async function lerEu(autorizacao: string | undefined, deps: Dependencias) {
  const sessao = await abrirSessao(autorizacao, deps);
  const profissional = await deps.pool.query<{ id: string; papel: string }>(
    "select id, papel from profissional where usuario_id = $1",
    [sessao.usuarioId],
  );
  const ficha = profissional.rows[0];
  let situacao = sessao.situacao;

  if (situacao === "convite_pendente") {
    let acoes: string[];
    try {
      acoes = await deps.portas.lerAcoesRequeridas(sessao.contaId);
    } catch (erro) {
      if (erro instanceof ErroHttp) throw erro;
      throw new ErroHttp(502, "Não foi possível confirmar o login.");
    }
    if (!acoes.includes("UPDATE_PASSWORD")) {
      const cliente = await deps.pool.connect();
      let mudou = false;
      try {
        await cliente.query("begin");
        const atualizado = await cliente.query(
          "update usuario set situacao = 'ativo' where id = $1 and situacao = 'convite_pendente'",
          [sessao.usuarioId],
        );
        mudou = (atualizado.rowCount ?? 0) > 0;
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
      if (mudou) {
        situacao = "ativo";
        if (ficha) {
          await deps.pool.query(
            `insert into auditoria (
               id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
             ) values ($1, now(), $2, 'profissional', $3, 'editar', 'situacao', 'convite_pendente', 'ativo')`,
            [randomUUID(), sessao.usuarioId, ficha.id],
          );
        }
      }
    }
  }

  if (situacao === "ativo" && ficha) {
    await concluirPedidoSenha(sessao, ficha.id, deps);
  }

  return {
    tipo: sessao.tipo,
    email: sessao.email,
    situacao,
    papel: ficha?.papel ?? (sessao.papeis.includes("gestao") ? "gestao" : (sessao.papeis[0] ?? "")),
  };
}

/** Acompanhamento da gestão: uma falha aqui não impede a entrada, e o próximo `/eu` conclui. */
async function concluirPedidoSenha(
  sessao: { usuarioId: string; contaId: string },
  fichaId: string,
  deps: Dependencias,
): Promise<void> {
  try {
    // `decidido_em` vai e volta como texto: o `Date` perderia os microssegundos.
    const aprovado = await deps.pool.query<{ id: string; decidido_em: string }>(
      `select id, decidido_em::text as decidido_em from pedido_senha
       where usuario_id = $1 and situacao = 'aprovado'`,
      [sessao.usuarioId],
    );
    const pedido = aprovado.rows[0];
    if (!pedido) return;
    const acoes = await deps.portas.lerAcoesRequeridas(sessao.contaId);
    if (acoes.includes("UPDATE_PASSWORD")) return;

    const cliente = await deps.pool.connect();
    try {
      await cliente.query("begin");
      // Se a gestão gerou outra senha depois da leitura acima, `decidido_em` mudou e nada conclui.
      const concluido = await cliente.query(
        `update pedido_senha set situacao = 'concluido', concluido_em = now()
         where id = $1 and situacao = 'aprovado' and decidido_em = $2::timestamptz`,
        [pedido.id, pedido.decidido_em],
      );
      if ((concluido.rowCount ?? 0) > 0) {
        await cliente.query(
          `insert into auditoria (
             id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
           ) values ($1, now(), $2, 'profissional', $3, 'editar', 'pedido_senha', 'aprovado', 'concluido')`,
          [randomUUID(), sessao.usuarioId, fichaId],
        );
      }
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
  } catch {
    logger.warn({ evento: "conclusao_pedido_senha", usuarioId: sessao.usuarioId });
  }
}
