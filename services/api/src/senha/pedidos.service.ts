import { randomUUID } from "node:crypto";
import { setTimeout as esperar } from "node:timers/promises";
import { Logger } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import {
  type AtorGestao,
  type Dependencias,
  escopoDoCliente,
  exigirGestaoLocal,
} from "../auth/guard.ts";
import { normalizarOrigem } from "../origem.ts";
import { senhaTemporaria } from "../profissionais/criar.ts";

const logger = new Logger("PedidosSenha");

export const MENSAGEM_PEDIDO =
  "Se o e-mail for de um profissional ativo, o pedido foi registrado. Procure a gestão responsável pela sua unidade, com documento com foto, para receber a senha nova.";
export const MENSAGEM_LIMITE = "Muitas tentativas. Tente de novo em alguns minutos.";
export const MENSAGEM_SEM_EMAIL = "Informe o e-mail.";
export const MENSAGEM_SEM_CONFERENCIA =
  "Informe como a identidade foi conferida, em 3 a 200 caracteres.";
export const MENSAGEM_DOCUMENTO =
  "Não use números longos na conferência, como documento, telefone ou data com pontos.";
export const MENSAGEM_NAO_ENCONTRADO = "Pedido não encontrado.";
export const MENSAGEM_DECIDIDO = "O pedido já foi decidido.";
export const MENSAGEM_FECHAR_INCERTO =
  "A senha pode ter mudado. Gere outra antes de fechar o pedido.";
export const MENSAGEM_INCERTA =
  "Não foi possível confirmar a senha nova. Gere a senha de novo.";

const TRAVA_ORIGEM = 915040;
const LIMITE_TENTATIVAS = 5;
const TRAVA_INDISPONIVEL = "55P03";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Só ficha de profissional: um pedido nunca alcança conta de admin, gestor ou paciente. */
const PEDIDO_DE_PROFISSIONAL = `
  from pedido_senha ps
  join usuario u on u.id = ps.usuario_id and u.perfil = 'profissional'
  join profissional p on p.usuario_id = u.id`;

const PEDIU_DE_NOVO = "(ps.situacao = 'aprovado' and ps.ultimo_pedido_em > ps.decidido_em)";

type SituacaoPedido = "aberto" | "aprovado" | "suspeito" | "concluido";

export type PedidoSenha = {
  id: string;
  profissionalId: string;
  nome: string;
  email: string;
  unidade: string;
  clienteNome: string;
  situacao: SituacaoPedido;
  abertoEm: string;
  ultimoPedidoEm: string;
  vezes: number;
  primeiraOrigem: string | null;
  ultimaOrigem: string | null;
  conferencia: string | null;
  decididoPor: string | null;
  decididoEm: string | null;
  concluidoEm: string | null;
  pediuDeNovo: boolean;
  senhaIncerta: boolean;
  suspeitosAntes: number;
};

type LinhaPedido = Omit<
  PedidoSenha,
  "abertoEm" | "ultimoPedidoEm" | "decididoEm" | "concluidoEm"
> & {
  abertoEm: Date;
  ultimoPedidoEm: Date;
  decididoEm: Date | null;
  concluidoEm: Date | null;
};

type PedidoTravado = {
  situacao: SituacaoPedido;
  senha_incerta: boolean;
  conta_id: string;
  usuario_situacao: string;
  profissional_id: string;
};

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
    for (;;) {
      const falta = opcoes.minimoMs - (performance.now() - inicio);
      if (falta <= 0) break;
      await esperar(Math.ceil(falta));
    }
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

export async function listarPedidosSenha(
  autorizacao: string | undefined,
  deps: Dependencias,
): Promise<{ aguardando: number; pedidos: PedidoSenha[] }> {
  const ator = await exigirGestaoLocal(autorizacao, deps, "Sem permissão.");
  const valores: unknown[] = [];
  const escopo = escopoDoCliente(ator, "p", valores);
  const filtro = escopo ? `and ${escopo}` : "";

  const contagem = await deps.pool.query<{ total: number }>(
    `select count(*)::int as total ${PEDIDO_DE_PROFISSIONAL}
     where (ps.situacao = 'aberto' or ${PEDIU_DE_NOVO}) ${filtro}`,
    valores,
  );
  const linhas = await deps.pool.query<LinhaPedido>(
    `select ps.id, p.id as "profissionalId", u.nome, u.email, p.unidade,
            c.nome as "clienteNome", ps.situacao, ps.aberto_em as "abertoEm",
            ps.ultimo_pedido_em as "ultimoPedidoEm", ps.vezes,
            ps.primeira_origem as "primeiraOrigem", ps.ultima_origem as "ultimaOrigem",
            ps.conferencia, d.nome as "decididoPor", ps.decidido_em as "decididoEm",
            ps.concluido_em as "concluidoEm",
            ${PEDIU_DE_NOVO} as "pediuDeNovo",
            ps.senha_incerta_em is not null as "senhaIncerta",
            (select count(*)::int from pedido_senha ps2
             join profissional p2
               on p2.usuario_id = ps2.usuario_id and p2.cliente_id = p.cliente_id
             where ps2.usuario_id = ps.usuario_id and ps2.id <> ps.id
               and ps2.situacao = 'suspeito') as "suspeitosAntes"
     ${PEDIDO_DE_PROFISSIONAL}
     join cliente c on c.id = p.cliente_id
     left join usuario d on d.id = ps.decidido_por
     where true ${filtro}
     order by case ps.situacao when 'aberto' then 0 when 'aprovado' then 1 else 2 end,
              ps.ultimo_pedido_em desc, ps.id
     limit 200`,
    valores,
  );
  return {
    aguardando: contagem.rows[0]?.total ?? 0,
    pedidos: linhas.rows.map((linha) => ({
      ...linha,
      abertoEm: linha.abertoEm.toISOString(),
      ultimoPedidoEm: linha.ultimoPedidoEm.toISOString(),
      decididoEm: linha.decididoEm?.toISOString() ?? null,
      concluidoEm: linha.concluidoEm?.toISOString() ?? null,
    })),
  };
}

export async function aprovarPedidoSenha(
  pedido: {
    autorizacao: string | undefined;
    id: string;
    corpo: { conferencia?: unknown } | undefined;
  },
  deps: Dependencias,
): Promise<{ senhaTemporaria: string }> {
  const { id } = pedido;
  const ator = await exigirGestaoLocal(pedido.autorizacao, deps, "Sem permissão.");
  if (!UUID.test(id)) throw new ErroHttp(404, MENSAGEM_NAO_ENCONTRADO);
  const conferencia = lerConferencia(pedido.corpo?.conferencia);

  // Gravada antes de falar com a autenticação: se a API cair no meio, o pedido já está marcado.
  await emTransacao(deps.pool, async (cliente) => {
    await travarParaAprovar(cliente, ator, id);
    await marcarIncerta(cliente, id);
  });

  const senha = senhaTemporaria();
  const chamada: { alvo?: PedidoTravado } = {};
  try {
    await emTransacao(deps.pool, async (cliente) => {
      const alvo = await travarParaAprovar(cliente, ator, id);
      chamada.alvo = alvo;
      await deps.portas.definirSenhaTemporaria(alvo.conta_id, senha);
      await cliente.query(
        `update pedido_senha
         set situacao = 'aprovado', conferencia = $2, decidido_por = $3, decidido_em = now(),
             senha_incerta_em = null
         where id = $1`,
        [id, conferencia, ator.usuarioId],
      );
      const auditar = (campo: string, anterior: string | null, novo: string | null) =>
        auditarFicha(cliente, ator.usuarioId, alvo.profissional_id, campo, anterior, novo);
      await auditar("senha_temporaria", null, null);
      await auditar("pedido_senha", alvo.situacao, "aprovado");
      await auditar("conferencia_senha", null, conferencia);
    });
  } catch (erro) {
    // Antes da chamada à autenticação nada mudou na conta, e o erro é o da própria checagem.
    if (!chamada.alvo) throw erro;
    await registrarIncerteza(deps.pool, ator, id, chamada.alvo);
    throw new ErroHttp(502, MENSAGEM_INCERTA);
  }
  return { senhaTemporaria: senha };
}

export async function marcarPedidoSuspeito(
  pedido: { autorizacao: string | undefined; id: string },
  deps: Dependencias,
): Promise<{ situacao: "suspeito" }> {
  const { id } = pedido;
  const ator = await exigirGestaoLocal(pedido.autorizacao, deps, "Sem permissão.");
  if (!UUID.test(id)) throw new ErroHttp(404, MENSAGEM_NAO_ENCONTRADO);

  await emTransacao(deps.pool, async (cliente) => {
    const alvo = await travarPedido(cliente, ator, id, "ps");
    if (alvo.situacao !== "aberto") throw new ErroHttp(409, MENSAGEM_DECIDIDO);
    if (alvo.senha_incerta) throw new ErroHttp(409, MENSAGEM_FECHAR_INCERTO);
    await cliente.query(
      `update pedido_senha set situacao = 'suspeito', decidido_por = $2, decidido_em = now()
       where id = $1`,
      [id, ator.usuarioId],
    );
    await auditarFicha(
      cliente,
      ator.usuarioId,
      alvo.profissional_id,
      "pedido_senha",
      "aberto",
      "suspeito",
    );
  });
  return { situacao: "suspeito" };
}

function lerConferencia(recebida: unknown): string {
  const texto = typeof recebida === "string" ? recebida.trim() : "";
  // Conta como o `char_length` do banco. O nulo não cabe em `text`. Recusar os dois aqui evita
  // uma falha depois de a senha já ter mudado.
  const tamanho = [...texto].length;
  if (tamanho < 3 || tamanho > 200 || texto.includes("\0")) {
    throw new ErroHttp(400, MENSAGEM_SEM_CONFERENCIA);
  }
  if (/\d{6}/.test(texto.replace(/[.\s\p{Pd}]/gu, ""))) {
    throw new ErroHttp(400, MENSAGEM_DOCUMENTO);
  }
  return texto;
}

/** Pedido de outro cliente responde igual a pedido inexistente. */
async function travarPedido(
  cliente: PoolClient,
  ator: AtorGestao,
  id: string,
  travas: "ps" | "ps, u",
): Promise<PedidoTravado> {
  const valores: unknown[] = [id];
  const escopo = escopoDoCliente(ator, "p", valores);
  const linhas = await cliente.query<PedidoTravado>(
    `select ps.situacao, ps.senha_incerta_em is not null as senha_incerta,
            u.conta_id, u.situacao as usuario_situacao, p.id as profissional_id
     ${PEDIDO_DE_PROFISSIONAL}
     where ps.id = $1 ${escopo ? `and ${escopo}` : ""}
     for update of ${travas}`,
    valores,
  );
  const linha = linhas.rows[0];
  if (!linha) throw new ErroHttp(404, MENSAGEM_NAO_ENCONTRADO);
  return linha;
}

/** Trava também `usuario`: uma edição simultânea da ficha regravaria a conta com a senha antiga. */
async function travarParaAprovar(
  cliente: PoolClient,
  ator: AtorGestao,
  id: string,
): Promise<PedidoTravado> {
  const alvo = await travarPedido(cliente, ator, id, "ps, u");
  if (alvo.situacao !== "aberto" && alvo.situacao !== "aprovado") {
    throw new ErroHttp(409, MENSAGEM_DECIDIDO);
  }
  if (alvo.usuario_situacao !== "ativo") {
    throw new ErroHttp(409, "O profissional não está ativo.");
  }
  return alvo;
}

async function marcarIncerta(cliente: PoolClient, id: string): Promise<void> {
  await cliente.query("update pedido_senha set senha_incerta_em = now() where id = $1", [id]);
}

/** A autenticação pode ter trocado a senha antes do erro. Outra aprovação pode ter limpado a marca. */
async function registrarIncerteza(
  pool: Pool,
  ator: AtorGestao,
  id: string,
  alvo: PedidoTravado,
): Promise<void> {
  logger.warn({ evento: "senha_temporaria_incerta", conta_id: alvo.conta_id });
  try {
    await emTransacao(pool, async (cliente) => {
      await marcarIncerta(cliente, id);
      await auditarFicha(
        cliente,
        ator.usuarioId,
        alvo.profissional_id,
        "senha_temporaria_incerta",
        null,
        null,
      );
    });
  } catch {
    logger.warn({ evento: "senha_temporaria_incerta_nao_registrada", conta_id: alvo.conta_id });
  }
}

async function auditarFicha(
  cliente: PoolClient,
  autorId: string,
  profissionalId: string,
  campo: string,
  anterior: string | null,
  novo: string | null,
): Promise<void> {
  await cliente.query(
    `insert into auditoria (
       id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
     ) values ($1, now(), $2, 'profissional', $3, 'editar', $4, $5, $6)`,
    [randomUUID(), autorId, profissionalId, campo, anterior, novo],
  );
}

async function emTransacao(
  pool: Pool,
  acao: (cliente: PoolClient) => Promise<void>,
): Promise<void> {
  const cliente = await pool.connect();
  try {
    await cliente.query("begin");
    await acao(cliente);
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
