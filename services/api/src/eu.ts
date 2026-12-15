import { randomUUID } from "node:crypto";
import { ErroHttp } from "./auth/erro.ts";
import { abrirSessao, type Dependencias } from "./auth/guard.ts";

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
      acoes = await deps.portas.lerAcoesRequeridas(sessao.keycloakId);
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

  return {
    tipo: sessao.tipo,
    email: sessao.email,
    situacao,
    papel: ficha?.papel ?? (sessao.papeis.includes("gestao") ? "gestao" : (sessao.papeis[0] ?? "")),
  };
}
