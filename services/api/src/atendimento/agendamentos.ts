import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import type { Dependencias } from "../auth/guard.ts";
import {
  type Agendamento,
  auditar,
  type Cliente,
  ehUuid,
  emTransacao,
  exigirAgendavel,
  exigirVisivel,
  lerAgora,
  lerConfiguracao,
  momentoSql,
  SELECT_AGENDAMENTO,
  travarAgenda,
} from "./agenda.ts";
import { type Ator, exigirEquipe } from "./equipe.ts";
import { type EsquemasAgenda, lerCorpo } from "./esquemas.ts";
import { motivoDeRecusa } from "./horarios.ts";

const RECUSAS = {
  passado: [400, "Escolha um horário futuro."],
  fora_do_expediente: [409, "Fora do expediente do profissional."],
  bloqueado: [409, "Horário bloqueado."],
} as const;

export async function marcarConsulta(
  pedido: { autorizacao?: string; corpo: unknown },
  deps: Dependencias,
  esquema: EsquemasAgenda["corpoAgendamento"],
): Promise<Agendamento> {
  const ator = await exigirEquipe(pedido.autorizacao, deps);
  const corpo = lerCorpo(esquema, pedido.corpo);

  return gravarConsulta(deps.pool, async (cliente) => {
    await travarAgenda(cliente, corpo.profissionalId);
    const profissional = await exigirVisivel(cliente, ator, corpo.profissionalId);
    if (!profissional.agendavel) throw new ErroHttp(404, "Profissional não encontrado.");
    await exigirPacienteAtivo(cliente, corpo.pacienteId, ator.unidadeId);

    // a resposta da primeira tentativa pode ter se perdido
    const existente = await cliente.query<Agendamento>(
      `${SELECT_AGENDAMENTO}
       where a.profissional_id = $1 and a.paciente_id = $2 and a.unidade_id = $3
         and a.inicio = $4 and a.situacao = 'agendado'`,
      [profissional.id, corpo.pacienteId, ator.unidadeId, corpo.inicio],
    );
    if (existente.rows[0]) return existente.rows[0];

    return inserir(cliente, ator, {
      profissionalId: profissional.id,
      pacienteId: corpo.pacienteId,
      inicio: corpo.inicio,
      reagendadoDe: null,
    });
  });
}

export async function cancelarConsulta(
  pedido: { autorizacao?: string; id: string; corpo: unknown },
  deps: Dependencias,
  esquema: EsquemasAgenda["corpoCancelamento"],
): Promise<{ ok: true }> {
  const ator = await exigirEquipe(pedido.autorizacao, deps);
  const { motivo } = lerCorpo(esquema, pedido.corpo);

  return emTransacao(deps.pool, async (cliente) => {
    const consulta = await travarConsulta(cliente, ator, pedido.id);
    await exigirCancelavel(cliente, consulta);
    await gravarCancelamento(cliente, ator, consulta.id, motivo);
    await auditar(cliente, {
      autorId: ator.usuarioId,
      ficha: "agendamento",
      fichaId: consulta.id,
      acao: "cancelar",
      campo: "situacao",
      anterior: "agendado",
      novo: "cancelado",
    });
    return { ok: true };
  });
}

export async function reagendarConsulta(
  pedido: { autorizacao?: string; id: string; corpo: unknown },
  deps: Dependencias,
  esquema: EsquemasAgenda["corpoReagendamento"],
): Promise<Agendamento> {
  const ator = await exigirEquipe(pedido.autorizacao, deps);
  const { inicio } = lerCorpo(esquema, pedido.corpo);

  return gravarConsulta(deps.pool, async (cliente) => {
    const consulta = await travarConsulta(cliente, ator, pedido.id);
    if (consulta.situacao === "cancelado") {
      // a resposta da primeira tentativa pode ter se perdido
      const sucessora = await cliente.query<Agendamento>(
        `${SELECT_AGENDAMENTO}
         where a.reagendado_de = $1 and a.inicio = $2 and a.situacao = 'agendado'`,
        [consulta.id, inicio],
      );
      if (sucessora.rows[0]) return sucessora.rows[0];
    }
    await exigirCancelavel(cliente, consulta);
    await exigirAgendavel(cliente, ator, consulta.profissionalId);
    await exigirPacienteAtivo(cliente, consulta.pacienteId);
    if (inicio === consulta.inicio) {
      throw new ErroHttp(400, "Escolha um horário diferente do atual.");
    }

    await gravarCancelamento(cliente, ator, consulta.id, "Reagendado.");
    await auditar(cliente, {
      autorId: ator.usuarioId,
      ficha: "agendamento",
      fichaId: consulta.id,
      acao: "reagendar",
      campo: "inicio",
      anterior: consulta.inicio,
      novo: inicio,
    });
    return inserir(cliente, ator, {
      profissionalId: consulta.profissionalId,
      pacienteId: consulta.pacienteId,
      inicio,
      reagendadoDe: consulta.id,
    });
  });
}

type Consulta = {
  id: string;
  profissionalId: string;
  pacienteId: string;
  inicio: string;
  situacao: "agendado" | "cancelado";
};

async function travarConsulta(cliente: Cliente, ator: Ator, id: string): Promise<Consulta> {
  const naoEncontrada = new ErroHttp(404, "Consulta não encontrada.");
  if (!ehUuid(id)) throw naoEncontrada;
  const dona = await cliente.query<{ profissional_id: string }>(
    "select profissional_id from agendamento where id = $1 and unidade_id = $2",
    [id, ator.unidadeId],
  );
  if (!dona.rows[0]) throw naoEncontrada;
  await travarAgenda(cliente, dona.rows[0].profissional_id);
  const linhas = await cliente.query<Consulta>(
    `select a.id, a.profissional_id as "profissionalId", a.paciente_id as "pacienteId",
            ${momentoSql("a.inicio")} as inicio, a.situacao
     from agendamento a
     where a.id = $1
     for update`,
    [id],
  );
  return linhas.rows[0];
}

async function exigirCancelavel(cliente: Cliente, consulta: Consulta): Promise<void> {
  if (consulta.situacao === "cancelado") {
    throw new ErroHttp(409, "Esta consulta já foi cancelada.");
  }
  if (consulta.inicio <= (await lerAgora(cliente))) {
    throw new ErroHttp(409, "Esta consulta já começou ou já passou.");
  }
}

// Sem unidade, só confere se a ficha continua ativa: é o caso de reagendar.
async function exigirPacienteAtivo(
  cliente: Cliente,
  id: string,
  unidadeId: string | null = null,
): Promise<void> {
  const linhas = await cliente.query(
    `select 1 from paciente
     where id = $1 and situacao = 'ativo' and ($2::uuid is null or unidade_id = $2)`,
    [id, unidadeId],
  );
  if (linhas.rows.length === 0) throw new ErroHttp(404, "Paciente não encontrado.");
}

async function gravarCancelamento(
  cliente: Cliente,
  ator: Ator,
  id: string,
  motivo: string,
): Promise<void> {
  await cliente.query(
    `update agendamento
     set situacao = 'cancelado', motivo_cancelamento = $2, cancelado_em = now(), cancelado_por = $3
     where id = $1`,
    [id, motivo, ator.usuarioId],
  );
}

async function inserir(
  cliente: Cliente,
  ator: Ator,
  consulta: {
    profissionalId: string;
    pacienteId: string;
    inicio: string;
    reagendadoDe: string | null;
  },
): Promise<Agendamento> {
  const { intervalos, bloqueios } = await lerConfiguracao(cliente, consulta.profissionalId);
  const agora = await lerAgora(cliente);
  const recusa = motivoDeRecusa(consulta.inicio, { intervalos, bloqueios, agora });
  if (recusa) {
    const [status, mensagem] = RECUSAS[recusa];
    throw new ErroHttp(status, mensagem);
  }

  const id = randomUUID();
  await cliente.query(
    `insert into agendamento (
       id, profissional_id, paciente_id, unidade_id, inicio, situacao, reagendado_de, criado_por
     ) values ($1, $2, $3, $4, $5, 'agendado', $6, $7)`,
    [
      id,
      consulta.profissionalId,
      consulta.pacienteId,
      ator.unidadeId,
      consulta.inicio,
      consulta.reagendadoDe,
      ator.usuarioId,
    ],
  );
  await auditar(cliente, {
    autorId: ator.usuarioId,
    ficha: "agendamento",
    fichaId: id,
    acao: "criar",
    campo: "inicio",
    novo: consulta.inicio,
  });
  const criada = await cliente.query<Agendamento>(`${SELECT_AGENDAMENTO} where a.id = $1`, [id]);
  return criada.rows[0];
}

async function gravarConsulta(
  pool: Pool,
  acao: (cliente: PoolClient) => Promise<Agendamento>,
): Promise<Agendamento> {
  try {
    return await emTransacao(pool, acao);
  } catch (erro) {
    throw traduzirConflito(erro);
  }
}

function traduzirConflito(erro: unknown): unknown {
  const { code, constraint } = (erro ?? {}) as { code?: string; constraint?: string };
  if (code === "23505" && constraint === "agendamento_profissional_inicio_key") {
    return new ErroHttp(409, "Horário já ocupado. Escolha outro.");
  }
  if (code === "23505" && constraint === "agendamento_paciente_inicio_key") {
    return new ErroHttp(409, "O paciente já tem consulta neste horário.");
  }
  // dois reagendamentos cruzados do mesmo paciente esperam um pelo outro
  if (code === "40P01") return new ErroHttp(409, "A agenda mudou. Atualize e tente de novo.");
  return erro;
}
