import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { ErroHttp } from "../../../compartilhado/erro.ts";
import type { PortaUsuarios } from "../../dominio/usuarios.ts";

export function usuariosPg(pool: Pool): PortaUsuarios {
  return {
    async garantirAdministrador(sub, email, nome) {
      const existente = await pool.query<{ id: string }>(
        "select id from usuario where keycloak_id = $1",
        [sub],
      );
      if (existente.rows[0]) return existente.rows[0].id;

      const id = randomUUID();
      try {
        await pool.query(
          `insert into usuario (id, keycloak_id, email, nome, tipo, situacao)
           values ($1, $2, $3, $4, 'administrador', 'ativo')`,
          [id, sub, email, nome],
        );
        return id;
      } catch (erro) {
        if (!ehUnico(erro)) throw erro;
        if (erro.constraint === "usuario_keycloak_id_key") {
          const deNovo = await pool.query<{ id: string }>(
            "select id from usuario where keycloak_id = $1",
            [sub],
          );
          if (deNovo.rows[0]) return deNovo.rows[0].id;
        }
        const tipo = await pool.query<{ tipo: string }>(
          "select tipo from usuario where lower(email) = $1",
          [email],
        );
        const nomeTipo = tipo.rows[0]?.tipo;
        if (!nomeTipo) throw erro;
        throw new ErroHttp(409, `E-mail já cadastrado como ${nomeTipo}.`);
      }
    },

    async buscarSessao(sub) {
      const linha = await pool.query<{
        id: string;
        tipo: string;
        email: string;
        situacao: string;
      }>("select id, tipo, email, situacao from usuario where keycloak_id = $1", [sub]);
      return linha.rows[0] ?? null;
    },

    async buscarProfissional(usuarioId) {
      const profissional = await pool.query<{ id: string; papel: string }>(
        "select id, papel from profissional where usuario_id = $1",
        [usuarioId],
      );
      return profissional.rows[0] ?? null;
    },

    async ativarSeConvitePendente(usuarioId) {
      const cliente = await pool.connect();
      try {
        await cliente.query("begin");
        const atualizado = await cliente.query(
          "update usuario set situacao = 'ativo' where id = $1 and situacao = 'convite_pendente'",
          [usuarioId],
        );
        await cliente.query("commit");
        return (atualizado.rowCount ?? 0) > 0;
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
    },

    async auditar(entrada) {
      await pool.query(
        `insert into auditoria (
           id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
         ) values ($1, now(), $2, 'profissional', $3, $4, $5, $6, $7)`,
        [
          randomUUID(),
          entrada.autorId,
          entrada.fichaId,
          entrada.acao,
          entrada.campo,
          entrada.anterior,
          entrada.novo,
        ],
      );
    },
  };
}

function ehUnico(erro: unknown): erro is { code: string; constraint?: string } {
  return (
    typeof erro === "object" &&
    erro !== null &&
    "code" in erro &&
    (erro as { code?: string }).code === "23505"
  );
}
