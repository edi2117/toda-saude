import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import type { Dependencias } from "../auth/guard.ts";
import { type Ator, exigirEquipe } from "./equipe.ts";
import { type EsquemasAgenda, lerCorpo } from "./esquemas.ts";
import { type Intervalo, livres, motivoDeRecusa } from "./horarios.ts";

export type ProfissionalAgenda = {
  id: string;
  nome: string;
  papel: string;
  cbo: string;
  especialidade: string;
  agendavel: boolean;
};

export type Bloqueio = { id: string | null; inicio: string; fim: string; motivo: string | null };

export type Agendamento = {
  id: string;
  inicio: string;
  fim: string;
  paciente: { id: string; nome: string };
  profissional: { id: string; nome: string; cbo: string; especialidade: string };
};

export type Configuracao = { intervalos: Intervalo[]; bloqueios: Bloqueio[] };

export type Agenda = {
  agora: string;
  profissional: ProfissionalAgenda;
  intervalos: Intervalo[];
  bloqueios: Bloqueio[];
  agendamentos: Agendamento[];
  livres: string[];
};

export type Cliente = Pick<PoolClient, "query">;

export const AGORA = "(now() at time zone 'America/Sao_Paulo')";

export function momentoSql(expressao: string): string {
  return `to_char(${expressao}, 'YYYY-MM-DD"T"HH24:MI')`;
}

export const SELECT_AGENDAMENTO = `
  select a.id,
         ${momentoSql("a.inicio")} as inicio,
         ${momentoSql("a.inicio + interval '30 minutes'")} as fim,
         json_build_object('id', pa.id, 'nome', pa.nome) as paciente,
         json_build_object(
           'id', p.id, 'nome', u.nome, 'cbo', p.cbo, 'especialidade', c.descricao
         ) as profissional
  from agendamento a
  join paciente pa on pa.id = a.paciente_id
  join profissional p on p.id = a.profissional_id
  join usuario u on u.id = p.usuario_id
  join cbo c on c.codigo = p.cbo
`;

const AGENDAVEL = "(p.unidade_id is not distinct from $1::uuid and u.situacao <> 'bloqueado')";

// $1 é a unidade do ator
const SELECT_VISIVEIS = `
  select p.id, u.nome, p.papel, p.cbo, c.descricao as especialidade, ${AGENDAVEL} as agendavel
  from profissional p
  join usuario u on u.id = p.usuario_id
  join cbo c on c.codigo = p.cbo
  where (${AGENDAVEL} or exists (
    select 1 from agendamento a
    where a.profissional_id = p.id and a.unidade_id = $1
      and a.situacao = 'agendado' and a.inicio > ${AGORA}
  ))
`;

export function ehUuid(valor: string): boolean {
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(valor);
}

export async function emTransacao<T>(
  pool: Pool,
  acao: (cliente: PoolClient) => Promise<T>,
): Promise<T> {
  const cliente = await pool.connect();
  try {
    await cliente.query("begin");
    const resultado = await acao(cliente);
    await cliente.query("commit");
    return resultado;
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

export async function travarAgenda(cliente: Cliente, profissionalId: string): Promise<void> {
  // o mesmo uuid em maiúsculas teria outro hash, e a trava não valeria
  await cliente.query("select pg_advisory_xact_lock(73, hashtext($1))", [
    profissionalId.toLowerCase(),
  ]);
}

export async function auditar(
  cliente: Cliente,
  registro: {
    autorId: string;
    ficha: string;
    fichaId: string;
    acao: string;
    campo?: string;
    anterior?: string;
    novo?: string;
  },
): Promise<void> {
  await cliente.query(
    `insert into auditoria (
       id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
     ) values ($1, now(), $2, $3, $4, $5, $6, $7, $8)`,
    [
      randomUUID(),
      registro.autorId,
      registro.ficha,
      registro.fichaId,
      registro.acao,
      registro.campo ?? null,
      registro.anterior ?? null,
      registro.novo ?? null,
    ],
  );
}

export async function exigirVisivel(
  cliente: Cliente,
  ator: Ator,
  id: string,
): Promise<ProfissionalAgenda> {
  if (ehUuid(id)) {
    const linhas = await cliente.query<ProfissionalAgenda>(`${SELECT_VISIVEIS} and p.id = $2`, [
      ator.unidadeId,
      id,
    ]);
    if (linhas.rows[0]) return linhas.rows[0];
  }
  throw new ErroHttp(404, "Profissional não encontrado.");
}

export async function exigirAgendavel(
  cliente: Cliente,
  ator: Ator,
  id: string,
): Promise<ProfissionalAgenda> {
  const profissional = await exigirVisivel(cliente, ator, id);
  if (!profissional.agendavel) {
    throw new ErroHttp(409, "Este profissional não atende mais nesta unidade.");
  }
  return profissional;
}

export async function lerAgora(cliente: Cliente): Promise<string> {
  const linhas = await cliente.query<{ agora: string }>(`select ${momentoSql(AGORA)} as agora`);
  return linhas.rows[0].agora;
}

export async function lerIntervalos(
  cliente: Cliente,
  profissionalId: string,
): Promise<Intervalo[]> {
  const linhas = await cliente.query<Intervalo>(
    `select dia_semana as "diaSemana",
            to_char(inicio, 'HH24:MI') as inicio,
            to_char(fim, 'HH24:MI') as fim
     from agenda_expediente
     where profissional_id = $1
     order by dia_semana, agenda_expediente.inicio`,
    [profissionalId],
  );
  return linhas.rows;
}

export async function listarProfissionaisDaUnidade(
  autorizacao: string | undefined,
  deps: Dependencias,
): Promise<ProfissionalAgenda[]> {
  const ator = await exigirEquipe(autorizacao, deps);
  const linhas = await deps.pool.query<ProfissionalAgenda>(
    `${SELECT_VISIVEIS} order by u.nome, p.id`,
    [ator.unidadeId],
  );
  return linhas.rows;
}

export async function obterAgenda(
  pedido: { autorizacao?: string; id: string; de: unknown; ate: unknown },
  deps: Dependencias,
): Promise<Agenda> {
  const ator = await exigirEquipe(pedido.autorizacao, deps);
  const { de, ate } = lerPeriodo(pedido.de, pedido.ate);
  const profissional = await exigirVisivel(deps.pool, ator, pedido.id);

  const agora = await lerAgora(deps.pool);
  const intervalos = await lerIntervalos(deps.pool, profissional.id);
  const periodo = [profissional.id, de, ate, ator.unidadeId];
  const agendamentos = await deps.pool.query<Agendamento>(
    `${SELECT_AGENDAMENTO}
     where a.profissional_id = $1 and a.situacao = 'agendado'
       and a.inicio >= $2 and a.inicio < $3 and a.unidade_id = $4
     order by a.inicio`,
    periodo,
  );
  const bloqueios = await deps.pool.query<Bloqueio>(
    `select b.id, ${momentoSql("b.inicio")} as inicio, ${momentoSql("b.fim")} as fim, b.motivo
     from agenda_bloqueio b
     where b.profissional_id = $1 and b.inicio < $3 and b.fim > $2
     union all
     select null, ${momentoSql("a.inicio")}, ${momentoSql("a.inicio + interval '30 minutes'")},
            'Consulta em outra unidade'
     from agendamento a
     where a.profissional_id = $1 and a.situacao = 'agendado'
       and a.inicio >= $2 and a.inicio < $3 and a.unidade_id <> $4
     order by inicio, id`,
    periodo,
  );
  await auditar(deps.pool, {
    autorId: ator.usuarioId,
    ficha: "agenda",
    fichaId: profissional.id,
    acao: "ler",
    campo: "periodo",
    novo: `${de}/${ate}`,
  });
  return {
    agora,
    profissional,
    intervalos,
    bloqueios: bloqueios.rows,
    agendamentos: agendamentos.rows,
    livres: profissional.agendavel
      ? livres({
          intervalos,
          bloqueios: bloqueios.rows,
          ocupados: agendamentos.rows.map(({ inicio }) => inicio),
          de,
          ate,
          agora,
        })
      : [],
  };
}

export async function obterExpediente(
  autorizacao: string | undefined,
  id: string,
  deps: Dependencias,
): Promise<Configuracao> {
  const ator = await exigirEquipe(autorizacao, deps);
  await exigirVisivel(deps.pool, ator, id);
  return lerConfiguracao(deps.pool, id);
}

export async function salvarExpediente(
  pedido: { autorizacao?: string; id: string; corpo: unknown },
  deps: Dependencias,
  esquema: EsquemasAgenda["corpoExpediente"],
): Promise<Configuracao> {
  const ator = await exigirEquipe(pedido.autorizacao, deps);
  const { intervalos } = lerCorpo(esquema, pedido.corpo);

  return emTransacao(deps.pool, async (cliente) => {
    await travarAgenda(cliente, pedido.id);
    const { id } = await exigirAgendavel(cliente, ator, pedido.id);

    const agora = await lerAgora(cliente);
    const futuras = await consultasFuturas(cliente, id);
    recusarSeHaConsulta(
      futuras.filter(
        ({ inicio }) =>
          motivoDeRecusa(inicio, { intervalos, bloqueios: [], agora }) === "fora_do_expediente",
      ),
      ator,
      "Há consulta marcada fora desse expediente. Cancele ou reagende antes.",
    );

    const anterior = await lerIntervalos(cliente, id);
    await cliente.query("delete from agenda_expediente where profissional_id = $1", [id]);
    await cliente.query(
      `insert into agenda_expediente (id, profissional_id, dia_semana, inicio, fim)
       select novo.id, $1, novo.dia_semana, novo.inicio, novo.fim
       from unnest($2::uuid[], $3::smallint[], $4::time[], $5::time[])
         as novo (id, dia_semana, inicio, fim)`,
      [
        id,
        intervalos.map(() => randomUUID()),
        intervalos.map((intervalo) => intervalo.diaSemana),
        intervalos.map((intervalo) => intervalo.inicio),
        intervalos.map((intervalo) => intervalo.fim),
      ],
    );
    const configuracao = await lerConfiguracao(cliente, id);
    await auditar(cliente, {
      autorId: ator.usuarioId,
      ficha: "expediente",
      fichaId: id,
      acao: "editar",
      campo: "intervalos",
      anterior: JSON.stringify(anterior),
      novo: JSON.stringify(configuracao.intervalos),
    });
    return configuracao;
  });
}

export async function criarBloqueio(
  pedido: { autorizacao?: string; id: string; corpo: unknown },
  deps: Dependencias,
  esquema: EsquemasAgenda["corpoBloqueio"],
): Promise<Bloqueio> {
  const ator = await exigirEquipe(pedido.autorizacao, deps);
  const { inicio, fim, motivo } = lerCorpo(esquema, pedido.corpo);

  return emTransacao(deps.pool, async (cliente) => {
    await travarAgenda(cliente, pedido.id);
    const profissional = await exigirAgendavel(cliente, ator, pedido.id);
    if (fim <= (await lerAgora(cliente))) {
      throw new ErroHttp(400, "O bloqueio tem que terminar no futuro.");
    }
    const futuras = await consultasFuturas(cliente, profissional.id);
    recusarSeHaConsulta(
      futuras.filter((consulta) => consulta.inicio < fim && consulta.fim > inicio),
      ator,
      "Há consulta marcada nesse período. Cancele ou reagende antes.",
    );

    const id = randomUUID();
    await cliente.query(
      `insert into agenda_bloqueio (id, profissional_id, inicio, fim, motivo, criado_por)
       values ($1, $2, $3, $4, $5, $6)`,
      [id, profissional.id, inicio, fim, motivo, ator.usuarioId],
    );
    await auditar(cliente, {
      autorId: ator.usuarioId,
      ficha: "bloqueio",
      fichaId: id,
      acao: "criar",
    });
    return { id, inicio, fim, motivo };
  });
}

export async function removerBloqueio(
  autorizacao: string | undefined,
  id: string,
  deps: Dependencias,
): Promise<{ ok: true }> {
  const ator = await exigirEquipe(autorizacao, deps);
  const naoEncontrado = new ErroHttp(404, "Bloqueio não encontrado.");
  if (!ehUuid(id)) throw naoEncontrado;

  return emTransacao(deps.pool, async (cliente) => {
    const dono = await cliente.query<{ profissional_id: string }>(
      "select profissional_id from agenda_bloqueio where id = $1",
      [id],
    );
    if (!dono.rows[0]) throw naoEncontrado;
    await travarAgenda(cliente, dono.rows[0].profissional_id);
    const apagado = await cliente.query<{ id: string; inicio: string; fim: string }>(
      `delete from agenda_bloqueio b
       using profissional p, usuario u
       where b.id = $2 and p.id = b.profissional_id and u.id = p.usuario_id and ${AGENDAVEL}
       returning b.id, ${momentoSql("b.inicio")} as inicio, ${momentoSql("b.fim")} as fim`,
      [ator.unidadeId, id],
    );
    const bloqueio = apagado.rows[0];
    if (!bloqueio) throw naoEncontrado;
    await auditar(cliente, {
      autorId: ator.usuarioId,
      ficha: "bloqueio",
      fichaId: bloqueio.id,
      acao: "excluir",
      anterior: `${bloqueio.inicio}/${bloqueio.fim}`,
    });
    return { ok: true };
  });
}

const DIA = 86_400_000;

function lerPeriodo(de: unknown, ate: unknown): { de: string; ate: string } {
  if (ehData(de) && ehData(ate)) {
    const dias = (Date.parse(ate) - Date.parse(de)) / DIA;
    if (dias > 0 && dias <= 31) return { de, ate };
  }
  throw new ErroHttp(400, "Período inválido.");
}

function ehData(valor: unknown): valor is string {
  // o PostgreSQL não tem ano 0000
  if (typeof valor !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const data = new Date(valor);
  // 30 de fevereiro vira março em vez de falhar
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

export async function lerConfiguracao(
  cliente: Cliente,
  profissionalId: string,
): Promise<Configuracao> {
  const intervalos = await lerIntervalos(cliente, profissionalId);
  const bloqueios = await cliente.query<Bloqueio>(
    `select b.id, ${momentoSql("b.inicio")} as inicio, ${momentoSql("b.fim")} as fim, b.motivo
     from agenda_bloqueio b
     where b.profissional_id = $1 and b.fim > ${AGORA}
     order by b.inicio, b.id`,
    [profissionalId],
  );
  return { intervalos, bloqueios: bloqueios.rows };
}

type ConsultaFutura = { inicio: string; fim: string; unidadeId: string };

async function consultasFuturas(
  cliente: Cliente,
  profissionalId: string,
): Promise<ConsultaFutura[]> {
  const linhas = await cliente.query<ConsultaFutura>(
    `select ${momentoSql("a.inicio")} as inicio,
            ${momentoSql("a.inicio + interval '30 minutes'")} as fim,
            a.unidade_id as "unidadeId"
     from agendamento a
     where a.profissional_id = $1 and a.situacao = 'agendado' and a.inicio > ${AGORA}`,
    [profissionalId],
  );
  return linhas.rows;
}

function recusarSeHaConsulta(consultas: ConsultaFutura[], ator: Ator, mensagem: string): void {
  if (consultas.length === 0) return;
  // havendo consulta das duas, a da própria unidade é a que a equipe consegue resolver
  if (consultas.some((consulta) => consulta.unidadeId === ator.unidadeId)) {
    throw new ErroHttp(409, mensagem);
  }
  throw new ErroHttp(
    409,
    "Há consulta marcada em outra unidade nesse período. Peça à unidade anterior para cancelar.",
  );
}
