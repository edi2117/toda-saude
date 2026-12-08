import type { Pool } from "pg";
import { ErroHttp } from "../../../compartilhado/erro.ts";
import type { ProfissionalGravado } from "../../dominio/ficha.ts";
import type { PortaProfissionais } from "../../dominio/porta.ts";

type Linha = {
  id: string;
  nome: string;
  email: string;
  cbo: string;
  papel: string;
  conselho: string;
  numero_conselho: string;
  uf_conselho: string;
  unidade: string;
  equipe: string;
  microarea: string;
  situacao: string;
  usuario_id: string;
  keycloak_id: string;
};

const CONSULTA = `
  select p.id, u.nome, u.email, p.cbo, p.papel, p.conselho, p.numero_conselho,
         p.uf_conselho, p.unidade, p.equipe, p.microarea, u.situacao,
         u.id as usuario_id, u.keycloak_id
  from profissional p
  join usuario u on u.id = p.usuario_id
`;

export function profissionaisPg(pool: Pool): PortaProfissionais {
  return {
    async listar() {
      const linhas = await pool.query<Linha>(`${CONSULTA} order by u.nome, p.id`);
      return linhas.rows.map(gravadoDe);
    },

    async buscar(id) {
      const linhas = await pool.query<Linha>(`${CONSULTA} where p.id = $1`, [id]);
      const linha = linhas.rows[0];
      return linha ? gravadoDe(linha) : null;
    },

    async tipoDoEmail(email, excetoUsuarioId) {
      const linhas = excetoUsuarioId
        ? await pool.query<{ tipo: string }>(
            "select tipo from usuario where lower(email) = $1 and id <> $2",
            [email, excetoUsuarioId],
          )
        : await pool.query<{ tipo: string }>(
            "select tipo from usuario where lower(email) = $1",
            [email],
          );
      return linhas.rows[0]?.tipo ?? null;
    },

    async conselhoEmUso(conselho, uf, numero, excetoId) {
      const linhas = excetoId
        ? await pool.query(
            `select id from profissional
             where conselho = $1 and uf_conselho = $2 and numero_conselho = $3 and id <> $4`,
            [conselho, uf, numero, excetoId],
          )
        : await pool.query(
            `select id from profissional
             where conselho = $1 and uf_conselho = $2 and numero_conselho = $3`,
            [conselho, uf, numero],
          );
      return (linhas.rowCount ?? 0) > 0;
    },

    async inserir(novo) {
      const cliente = await pool.connect();
      try {
        await cliente.query("begin");
        await cliente.query(
          `insert into usuario (id, keycloak_id, email, nome, tipo, situacao)
           values ($1, $2, $3, $4, 'profissional', 'convite_pendente')`,
          [novo.usuarioId, novo.loginId, novo.email, novo.nome],
        );
        await cliente.query(
          `insert into profissional (
             id, usuario_id, cbo, papel, conselho, numero_conselho, uf_conselho, unidade, equipe, microarea
           ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            novo.profissionalId,
            novo.usuarioId,
            novo.cbo,
            novo.papel,
            novo.conselho,
            novo.numeroConselho,
            novo.ufConselho,
            novo.unidade,
            novo.equipe,
            novo.microarea,
          ],
        );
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
    },

    async atualizar(id, gravacao, durante) {
      const cliente = await pool.connect();
      try {
        await cliente.query("begin");
        const atual = await cliente.query<Linha>(`${CONSULTA} where p.id = $1 for update of p, u`, [id]);
        const linha = atual.rows[0];
        if (!linha) throw new ErroHttp(404, "Profissional não encontrado.");

        const repetido = await cliente.query<{ tipo: string }>(
          "select tipo from usuario where lower(email) = $1 and id <> $2",
          [gravacao.email, linha.usuario_id],
        );
        if (repetido.rows[0]) {
          throw new ErroHttp(409, `E-mail já cadastrado como ${repetido.rows[0].tipo}.`);
        }
        const conselho = await cliente.query(
          `select id from profissional
           where conselho = $1 and uf_conselho = $2 and numero_conselho = $3 and id <> $4`,
          [gravacao.conselho, gravacao.ufConselho, gravacao.numeroConselho, id],
        );
        if ((conselho.rowCount ?? 0) > 0) {
          throw new ErroHttp(409, "Número de conselho já cadastrado.");
        }

        await cliente.query("update usuario set nome = $1, email = $2 where id = $3", [
          gravacao.nome,
          gravacao.email,
          linha.usuario_id,
        ]);
        await cliente.query(
          `update profissional
           set cbo = $1, papel = $2, conselho = $3, numero_conselho = $4, uf_conselho = $5,
               unidade = $6, equipe = $7, microarea = $8
           where id = $9`,
          [
            gravacao.cbo,
            gravacao.papel,
            gravacao.conselho,
            gravacao.numeroConselho,
            gravacao.ufConselho,
            gravacao.unidade,
            gravacao.equipe,
            gravacao.microarea,
            id,
          ],
        );

        const anterior = gravadoDe(linha);
        await durante(anterior);
        await cliente.query("commit");
        return anterior;
      } catch (erro) {
        try {
          await cliente.query("rollback");
        } catch {
          // a transação já foi desfeita ou nem chegou a abrir
        }
        if (erro instanceof ErroHttp) throw erro;
        if (restricao(erro) === "usuario_email_key") {
          const tipo = await pool.query<{ tipo: string }>(
            "select tipo from usuario where lower(email) = $1",
            [gravacao.email],
          );
          throw new ErroHttp(409, `E-mail já cadastrado como ${tipo.rows[0]?.tipo ?? "profissional"}.`);
        }
        if (typeof restricao(erro) === "string") {
          throw new ErroHttp(409, "Número de conselho já cadastrado.");
        }
        throw erro;
      } finally {
        cliente.release();
      }
    },

    async listarCbos() {
      const lista = await pool.query<{ codigo: string; descricao: string }>(
        "select codigo, descricao from cbo order by codigo",
      );
      return lista.rows;
    },

    async buscarCbo(codigo) {
      const linha = await pool.query<{ codigo: string; descricao: string }>(
        "select codigo, descricao from cbo where codigo = $1",
        [codigo],
      );
      return linha.rows[0] ?? null;
    },
  };
}

function gravadoDe(linha: Linha): ProfissionalGravado {
  return {
    id: linha.id,
    nome: linha.nome,
    email: linha.email,
    cbo: linha.cbo,
    papel: linha.papel,
    conselho: linha.conselho,
    numeroConselho: linha.numero_conselho,
    ufConselho: linha.uf_conselho,
    unidade: linha.unidade,
    equipe: linha.equipe,
    microarea: linha.microarea,
    situacao: linha.situacao,
    usuarioId: linha.usuario_id,
    keycloakId: linha.keycloak_id,
  };
}

function restricao(erro: unknown): string | undefined {
  if (typeof erro !== "object" || erro === null || !("code" in erro)) return undefined;
  if ((erro as { code?: string }).code !== "23505") return undefined;
  return (erro as { constraint?: string }).constraint;
}
