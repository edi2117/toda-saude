import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import {
  type AtorGestao,
  type Dependencias,
  escopoDoCliente,
  exigirGestaoLocal,
} from "../auth/guard.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const HORA_HM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DURACOES_VALIDAS = new Set([15, 20, 30, 45, 60]);
const LIMITE_DIAS_PERIODO = 180;

export type MedicoAgendamentoRow = {
  id: string;
  nome: string;
  cpf: string | null;
  crm: string;
  conselho: string;
  numeroConselho: string;
  ufConselho: string;
  cbo: string;
  especialidade: string;
  unidade: string;
  clienteId: string;
};

export type SlotAgendamentoResposta = {
  id: string;
  clienteId: string;
  unidadeId: string;
  especialidade: string;
  data: string;
  horario: string;
  duracaoMin: number;
  medicoId: string | null;
  medicoNome: string | null;
  medicoCrm: string | null;
  medicoCpf: string | null;
  pacienteId: string | null;
  pacienteNome: string | null;
  pacienteCpf: string | null;
  pacienteTelefone: string | null;
};

type SlotDbRow = {
  id: string;
  cliente_id: string;
  unidade_id: string;
  especialidade: string;
  data: string;
  horario: string;
  duracao_min: number;
  medico_id: string | null;
  medico_nome: string | null;
  medico_conselho: string | null;
  medico_numero_conselho: string | null;
  medico_uf_conselho: string | null;
  medico_cpf: string | null;
  paciente_id: string | null;
  paciente_nome: string | null;
  paciente_cpf: string | null;
  paciente_telefone: string | null;
};

function formatarCrm(
  conselho: string | null,
  numero: string | null,
  uf: string | null,
): string | null {
  const num = (numero ?? "").trim();
  const ufLimpa = (uf ?? "").trim();
  if (!num) return conselho ? conselho.trim() : null;
  return ufLimpa ? `${num}-${ufLimpa}` : num;
}

function mapearSlot(row: SlotDbRow): SlotAgendamentoResposta {
  return {
    id: row.id,
    clienteId: row.cliente_id,
    unidadeId: row.unidade_id,
    especialidade: row.especialidade,
    data: row.data,
    horario: row.horario,
    duracaoMin: row.duracao_min,
    medicoId: row.medico_id,
    medicoNome: row.medico_nome,
    medicoCrm: row.medico_id
      ? formatarCrm(row.medico_conselho, row.medico_numero_conselho, row.medico_uf_conselho)
      : null,
    medicoCpf: row.medico_cpf,
    pacienteId: row.paciente_id,
    pacienteNome: row.paciente_nome,
    pacienteCpf: row.paciente_cpf,
    pacienteTelefone: row.paciente_telefone,
  };
}

function gerarDatas(
  dataInicio: string,
  dataFim: string,
  excluirSabado: boolean,
  excluirDomingo: boolean,
): string[] {
  if (!DATA_ISO.test(dataInicio) || !DATA_ISO.test(dataFim)) {
    throw new ErroHttp(400, "Informe um período válido (Data de Início até Data de Término).");
  }
  const [yi, mi, di] = dataInicio.split("-").map(Number);
  const [yf, mf, df] = dataFim.split("-").map(Number);
  const inicio = new Date(Date.UTC(yi!, mi! - 1, di!));
  const fim = new Date(Date.UTC(yf!, mf! - 1, df!));
  if (
    Number.isNaN(inicio.getTime()) ||
    Number.isNaN(fim.getTime()) ||
    inicio.getUTCFullYear() !== yi ||
    inicio.getUTCMonth() !== mi! - 1 ||
    inicio.getUTCDate() !== di ||
    fim.getUTCFullYear() !== yf ||
    fim.getUTCMonth() !== mf! - 1 ||
    fim.getUTCDate() !== df ||
    inicio > fim
  ) {
    throw new ErroHttp(400, "Informe um período válido (Data de Início até Data de Término).");
  }

  const diffDias = Math.floor((fim.getTime() - inicio.getTime()) / 86_400_000) + 1;
  if (diffDias > LIMITE_DIAS_PERIODO) {
    throw new ErroHttp(
      400,
      `O período máximo por operação é de ${LIMITE_DIAS_PERIODO} dias.`,
    );
  }

  const datas: string[] = [];
  const atual = new Date(inicio);
  while (atual <= fim) {
    const dow = atual.getUTCDay();
    if (!(excluirSabado && dow === 6) && !(excluirDomingo && dow === 0)) {
      const y = atual.getUTCFullYear();
      const m = String(atual.getUTCMonth() + 1).padStart(2, "0");
      const d = String(atual.getUTCDate()).padStart(2, "0");
      datas.push(`${y}-${m}-${d}`);
    }
    atual.setUTCDate(atual.getUTCDate() + 1);
  }
  if (datas.length === 0) {
    throw new ErroHttp(400, "Nenhum dia válido no período selecionado.");
  }
  return datas;
}

function gerarHorarios(horaInicio: string, horaFim: string, duracaoMin: number): string[] {
  if (!HORA_HM.test(horaInicio) || !HORA_HM.test(horaFim)) {
    throw new ErroHttp(400, "Informe horários válidos no formato HH:mm.");
  }
  if (!DURACOES_VALIDAS.has(duracaoMin)) {
    throw new ErroHttp(400, "A duração deve ser 15, 20, 30, 45 ou 60 minutos.");
  }
  const [hi, mi] = horaInicio.split(":").map(Number);
  const [hf, mf] = horaFim.split(":").map(Number);
  const inicioMin = hi! * 60 + mi!;
  const fimMin = hf! * 60 + mf!;
  if (inicioMin >= fimMin) {
    throw new ErroHttp(400, "O horário de início deve ser anterior ao término.");
  }
  const horarios: string[] = [];
  for (let min = inicioMin; min + duracaoMin <= fimMin; min += duracaoMin) {
    const hh = String(Math.floor(min / 60)).padStart(2, "0");
    const mm = String(min % 60).padStart(2, "0");
    horarios.push(`${hh}:${mm}`);
  }
  if (horarios.length === 0) {
    throw new ErroHttp(400, "O intervalo não comporta nenhum horário com a duração escolhida.");
  }
  return horarios;
}

async function exigirUnidadeNoEscopo(
  pool: Pool,
  ator: AtorGestao,
  unidadeId: string,
): Promise<{ id: string; clienteId: string; nome: string }> {
  if (!UUID.test(unidadeId)) {
    throw new ErroHttp(400, "Unidade inválida.");
  }
  const valores: unknown[] = [unidadeId];
  const escopo = escopoDoCliente(ator, "u", valores);
  const where = ["u.id = $1", escopo].filter(Boolean).join(" and ");
  const res = await pool.query<{ id: string; cliente_id: string; nome: string }>(
    `select u.id, u.cliente_id, u.nome from unidade u where ${where}`,
    valores,
  );
  const row = res.rows[0];
  if (!row) {
    throw new ErroHttp(404, "Unidade não encontrada.");
  }
  return { id: row.id, clienteId: row.cliente_id, nome: row.nome };
}

async function exigirMedicoNoCliente(
  pool: Pool,
  medicoId: string,
  clienteId: string,
): Promise<{ id: string; nome: string }> {
  if (!UUID.test(medicoId)) {
    throw new ErroHttp(400, "Médico inválido.");
  }
  const res = await pool.query<{ id: string; nome: string; situacao: string }>(
    `select p.id, u.nome, u.situacao
       from profissional p
       join usuario u on u.id = p.usuario_id
      where p.id = $1 and p.cliente_id = $2 and p.papel = 'medicina'`,
    [medicoId, clienteId],
  );
  const row = res.rows[0];
  if (!row) {
    throw new ErroHttp(404, "Médico não encontrado nesta unidade/cliente.");
  }
  if (row.situacao === "bloqueado") {
    throw new ErroHttp(400, "Não é possível vincular um médico inativo.");
  }
  return { id: row.id, nome: row.nome };
}

const SELECT_SLOTS = `
  select
    s.id,
    s.cliente_id,
    s.unidade_id,
    s.especialidade,
    to_char(s.data, 'YYYY-MM-DD') as data,
    s.horario,
    s.duracao_min,
    s.medico_id,
    um.nome as medico_nome,
    p.conselho as medico_conselho,
    p.numero_conselho as medico_numero_conselho,
    p.uf_conselho as medico_uf_conselho,
    p.cpf as medico_cpf,
    s.paciente_id,
    pac.nome as paciente_nome,
    pac.cpf as paciente_cpf,
    pac.telefone as paciente_telefone
  from agendamento_slot s
  left join profissional p on p.id = s.medico_id
  left join usuario um on um.id = p.usuario_id
  left join paciente pac on pac.id = s.paciente_id
`;

async function carregarSlotPorId(
  pool: Pool,
  ator: AtorGestao,
  slotId: string,
): Promise<SlotAgendamentoResposta> {
  if (!UUID.test(slotId)) {
    throw new ErroHttp(404, "Horário não encontrado.");
  }
  const valores: unknown[] = [slotId];
  const escopo = escopoDoCliente(ator, "s", valores);
  const where = ["s.id = $1", escopo].filter(Boolean).join(" and ");
  const res = await pool.query<SlotDbRow>(`${SELECT_SLOTS} where ${where}`, valores);
  const row = res.rows[0];
  if (!row) {
    throw new ErroHttp(404, "Horário não encontrado.");
  }
  return mapearSlot(row);
}

export async function listarMedicosAgendamento(
  autorizacao: string | undefined,
  deps: Dependencias,
  filtros?: { q?: unknown; unidadeId?: unknown },
): Promise<MedicoAgendamentoRow[]> {
  const ator = await exigirGestaoLocal(
    autorizacao,
    deps,
    "Sem permissão para gerenciar agendamentos.",
  );

  const valores: unknown[] = [];
  const condicoes: string[] = ["p.papel = 'medicina'", "u.situacao <> 'bloqueado'"];

  const unidadeBruta = typeof filtros?.unidadeId === "string" ? filtros.unidadeId.trim() : "";
  if (unidadeBruta) {
    const unidade = await exigirUnidadeNoEscopo(deps.pool, ator, unidadeBruta);
    valores.push(unidade.clienteId);
    condicoes.push(`p.cliente_id = $${valores.length}`);
  } else {
    const escopo = escopoDoCliente(ator, "p", valores);
    if (escopo) condicoes.push(escopo);
  }

  const busca = typeof filtros?.q === "string" ? filtros.q.trim() : "";
  if (busca) {
    const temLetras = /[a-z]/i.test(busca);
    const digitos = temLetras ? "" : busca.replace(/\D/g, "");
    valores.push(`%${busca}%`);
    const pTexto = `$${valores.length}`;
    if (digitos.length >= 2) {
      valores.push(`%${digitos}%`);
      const pDigitos = `$${valores.length}`;
      condicoes.push(
        `(u.nome ilike ${pTexto} or coalesce(p.cpf, '') like ${pDigitos} or p.numero_conselho ilike ${pTexto} or (p.numero_conselho || '-' || p.uf_conselho) ilike ${pTexto})`,
      );
    } else {
      condicoes.push(
        `(u.nome ilike ${pTexto} or p.numero_conselho ilike ${pTexto} or (p.numero_conselho || '-' || p.uf_conselho) ilike ${pTexto})`,
      );
    }
  }

  const sql = `
    select
      p.id,
      u.nome,
      p.cpf,
      p.conselho,
      p.numero_conselho,
      p.uf_conselho,
      p.cbo,
      c.descricao as especialidade,
      p.unidade,
      p.cliente_id
    from profissional p
    join usuario u on u.id = p.usuario_id
    join cbo c on c.codigo = p.cbo
    where ${condicoes.join(" and ")}
    order by lower(u.nome) asc
  `;

  const res = await deps.pool.query<{
    id: string;
    nome: string;
    cpf: string | null;
    conselho: string;
    numero_conselho: string;
    uf_conselho: string;
    cbo: string;
    especialidade: string;
    unidade: string;
    cliente_id: string;
  }>(sql, valores);

  return res.rows.map((row) => ({
    id: row.id,
    nome: row.nome,
    cpf: row.cpf,
    crm: formatarCrm(row.conselho, row.numero_conselho, row.uf_conselho) ?? "",
    conselho: row.conselho,
    numeroConselho: row.numero_conselho,
    ufConselho: row.uf_conselho,
    cbo: row.cbo,
    especialidade: row.especialidade,
    unidade: row.unidade,
    clienteId: row.cliente_id,
  }));
}

export async function listarSlotsAgendamento(
  autorizacao: string | undefined,
  deps: Dependencias,
  filtros?: { unidadeId?: unknown; especialidade?: unknown },
): Promise<SlotAgendamentoResposta[]> {
  const ator = await exigirGestaoLocal(
    autorizacao,
    deps,
    "Sem permissão para gerenciar agendamentos.",
  );

  const unidadeId = typeof filtros?.unidadeId === "string" ? filtros.unidadeId.trim() : "";
  const especialidade =
    typeof filtros?.especialidade === "string" ? filtros.especialidade.trim() : "";

  if (!unidadeId) {
    throw new ErroHttp(400, "Informe a unidade de atendimento.");
  }
  await exigirUnidadeNoEscopo(deps.pool, ator, unidadeId);

  const valores: unknown[] = [unidadeId];
  const condicoes: string[] = ["s.unidade_id = $1"];
  const escopo = escopoDoCliente(ator, "s", valores);
  if (escopo) condicoes.push(escopo);

  if (especialidade) {
    valores.push(especialidade);
    condicoes.push(`s.especialidade = $${valores.length}`);
  }

  const res = await deps.pool.query<SlotDbRow>(
    `${SELECT_SLOTS} where ${condicoes.join(" and ")} order by s.data asc, s.horario asc`,
    valores,
  );
  return res.rows.map(mapearSlot);
}

function extrairCorpoLote(corpo: unknown): {
  unidadeId: string;
  especialidade: string;
  dataInicio: string;
  dataFim: string;
  excluirSabado: boolean;
  excluirDomingo: boolean;
  horaInicio: string;
  horaFim: string;
  duracaoMin: number;
  medicoId: string | null;
} {
  if (!corpo || typeof corpo !== "object") {
    throw new ErroHttp(400, "Dados do período inválidos.");
  }
  const obj = corpo as Record<string, unknown>;
  const unidadeId = typeof obj.unidadeId === "string" ? obj.unidadeId.trim() : "";
  const especialidade = typeof obj.especialidade === "string" ? obj.especialidade.trim() : "";
  const dataInicio = typeof obj.dataInicio === "string" ? obj.dataInicio.trim() : "";
  const dataFim = typeof obj.dataFim === "string" ? obj.dataFim.trim() : "";
  const excluirSabado = obj.excluirSabado === true;
  const excluirDomingo = obj.excluirDomingo === true;
  const horaInicio = typeof obj.horaInicio === "string" ? obj.horaInicio.trim() : "";
  const horaFim = typeof obj.horaFim === "string" ? obj.horaFim.trim() : "";
  const duracaoMin = typeof obj.duracaoMin === "number" ? obj.duracaoMin : Number(obj.duracaoMin);
  const medicoId =
    typeof obj.medicoId === "string" && obj.medicoId.trim().length > 0
      ? obj.medicoId.trim()
      : null;

  if (!unidadeId) throw new ErroHttp(400, "Informe a unidade de atendimento.");
  if (!especialidade || especialidade.length > 120) {
    throw new ErroHttp(400, "Informe uma especialidade válida.");
  }

  return {
    unidadeId,
    especialidade,
    dataInicio,
    dataFim,
    excluirSabado,
    excluirDomingo,
    horaInicio,
    horaFim,
    duracaoMin,
    medicoId,
  };
}

export async function salvarLoteAgendamento(
  autorizacao: string | undefined,
  deps: Dependencias,
  corpo: unknown,
): Promise<{
  diasCriados: number;
  diasAtualizados: number;
  totalDias: number;
  datas: string[];
}> {
  const ator = await exigirGestaoLocal(
    autorizacao,
    deps,
    "Sem permissão para gerenciar agendamentos.",
  );
  const dados = extrairCorpoLote(corpo);
  const datas = gerarDatas(
    dados.dataInicio,
    dados.dataFim,
    dados.excluirSabado,
    dados.excluirDomingo,
  );
  const horarios = gerarHorarios(dados.horaInicio, dados.horaFim, dados.duracaoMin);
  const unidade = await exigirUnidadeNoEscopo(deps.pool, ator, dados.unidadeId);
  if (dados.medicoId) {
    await exigirMedicoNoCliente(deps.pool, dados.medicoId, unidade.clienteId);
  }

  const horariosDesejados = new Set(horarios);
  let diasCriados = 0;
  let diasAtualizados = 0;

  const client = await deps.pool.connect();
  try {
    await client.query("begin");

    for (const dataStr of datas) {
      const existentesRes = await client.query<{
        id: string;
        horario: string;
        paciente_id: string | null;
      }>(
        `select id, horario, paciente_id
           from agendamento_slot
          where unidade_id = $1 and especialidade = $2 and data = $3::date
          for update`,
        [unidade.id, dados.especialidade, dataStr],
      );

      if (existentesRes.rows.length > 0) {
        diasAtualizados += 1;
        const porHorario = new Map(existentesRes.rows.map((r) => [r.horario, r]));

        // Atualiza os horários mantidos ou insere os novos (preservando paciente_id e atualizando/removendo medico_id)
        for (const horario of horarios) {
          const existente = porHorario.get(horario);
          if (existente) {
            await client.query(
              `update agendamento_slot
                  set duracao_min = $1,
                      medico_id = $2,
                      atualizado_em = now()
                where id = $3`,
              [dados.duracaoMin, dados.medicoId, existente.id],
            );
          } else {
            await client.query(
              `insert into agendamento_slot
                 (id, cliente_id, unidade_id, especialidade, data, horario, duracao_min, medico_id, paciente_id)
               values ($1, $2, $3, $4, $5::date, $6, $7, $8, null)`,
              [
                randomUUID(),
                unidade.clienteId,
                unidade.id,
                dados.especialidade,
                dataStr,
                horario,
                dados.duracaoMin,
                dados.medicoId,
              ],
            );
          }
        }

        // Remove horários que saíram da grade apenas se não tiverem paciente; os que têm paciente ficam preservados
        for (const existente of existentesRes.rows) {
          if (horariosDesejados.has(existente.horario)) continue;
          if (existente.paciente_id === null) {
            await client.query("delete from agendamento_slot where id = $1", [existente.id]);
          } else {
            await client.query(
              `update agendamento_slot
                  set medico_id = $1,
                      atualizado_em = now()
                where id = $2`,
              [dados.medicoId, existente.id],
            );
          }
        }
      } else {
        diasCriados += 1;
        for (const horario of horarios) {
          await client.query(
            `insert into agendamento_slot
               (id, cliente_id, unidade_id, especialidade, data, horario, duracao_min, medico_id, paciente_id)
             values ($1, $2, $3, $4, $5::date, $6, $7, $8, null)`,
            [
              randomUUID(),
              unidade.clienteId,
              unidade.id,
              dados.especialidade,
              dataStr,
              horario,
              dados.duracaoMin,
              dados.medicoId,
            ],
          );
        }
      }
    }

    await client.query(
      `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_novo)
       values ($1, now(), $2, 'agendamento', $3, 'salvar-lote', 'periodo', $4)`,
      [
        randomUUID(),
        ator.usuarioId,
        unidade.id,
        `${dados.especialidade}:${dados.dataInicio}..${dados.dataFim}`,
      ],
    );

    await client.query("commit");
  } catch (erro) {
    try {
      await client.query("rollback");
    } catch {
      /* transação já encerrada */
    }
    throw erro;
  } finally {
    client.release();
  }

  return {
    diasCriados,
    diasAtualizados,
    totalDias: datas.length,
    datas,
  };
}

export async function atribuirMedicoPeriodo(
  autorizacao: string | undefined,
  deps: Dependencias,
  corpo: unknown,
): Promise<{
  diasCriados: number;
  diasAtualizados: number;
  slotsAtualizados: number;
  slotsCriados: number;
  totalDias: number;
  datas: string[];
}> {
  const ator = await exigirGestaoLocal(
    autorizacao,
    deps,
    "Sem permissão para gerenciar agendamentos.",
  );
  const dados = extrairCorpoLote(corpo);
  if (!dados.medicoId) {
    throw new ErroHttp(400, "Selecione um médico na lista de busca.");
  }
  const datas = gerarDatas(
    dados.dataInicio,
    dados.dataFim,
    dados.excluirSabado,
    dados.excluirDomingo,
  );
  const horarios = gerarHorarios(dados.horaInicio, dados.horaFim, dados.duracaoMin);
  const unidade = await exigirUnidadeNoEscopo(deps.pool, ator, dados.unidadeId);
  await exigirMedicoNoCliente(deps.pool, dados.medicoId, unidade.clienteId);

  let diasCriados = 0;
  let diasAtualizados = 0;
  let slotsAtualizados = 0;
  let slotsCriados = 0;

  const client = await deps.pool.connect();
  try {
    await client.query("begin");

    for (const dataStr of datas) {
      const upd = await client.query(
        `update agendamento_slot
            set medico_id = $1,
                atualizado_em = now()
          where unidade_id = $2 and especialidade = $3 and data = $4::date`,
        [dados.medicoId, unidade.id, dados.especialidade, dataStr],
      );
      if ((upd.rowCount ?? 0) > 0) {
        diasAtualizados += 1;
        slotsAtualizados += upd.rowCount ?? 0;
      } else {
        diasCriados += 1;
        for (const horario of horarios) {
          await client.query(
            `insert into agendamento_slot
               (id, cliente_id, unidade_id, especialidade, data, horario, duracao_min, medico_id, paciente_id)
             values ($1, $2, $3, $4, $5::date, $6, $7, $8, null)`,
            [
              randomUUID(),
              unidade.clienteId,
              unidade.id,
              dados.especialidade,
              dataStr,
              horario,
              dados.duracaoMin,
              dados.medicoId,
            ],
          );
          slotsCriados += 1;
        }
      }
    }

    await client.query(
      `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_novo)
       values ($1, now(), $2, 'agendamento', $3, 'atribuir-medico-lote', 'medico_id', $4)`,
      [randomUUID(), ator.usuarioId, unidade.id, dados.medicoId],
    );

    await client.query("commit");
  } catch (erro) {
    try {
      await client.query("rollback");
    } catch {
      /* transação já encerrada */
    }
    throw erro;
  } finally {
    client.release();
  }

  return {
    diasCriados,
    diasAtualizados,
    slotsAtualizados,
    slotsCriados,
    totalDias: datas.length,
    datas,
  };
}

export async function removerMedicoDoSlot(
  autorizacao: string | undefined,
  deps: Dependencias,
  slotId: string,
): Promise<SlotAgendamentoResposta> {
  const ator = await exigirGestaoLocal(
    autorizacao,
    deps,
    "Sem permissão para gerenciar agendamentos.",
  );
  const existente = await carregarSlotPorId(deps.pool, ator, slotId);

  await deps.pool.query(
    `update agendamento_slot
        set medico_id = null,
            atualizado_em = now()
      where id = $1`,
    [existente.id],
  );
  await deps.pool.query(
    `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo)
     values ($1, now(), $2, 'agendamento_slot', $3, 'remover-medico', 'medico_id', $4, null)`,
    [randomUUID(), ator.usuarioId, existente.id, existente.medicoId],
  );

  return carregarSlotPorId(deps.pool, ator, existente.id);
}

export async function agendarPacienteNoSlot(
  autorizacao: string | undefined,
  deps: Dependencias,
  slotId: string,
  corpo: unknown,
): Promise<SlotAgendamentoResposta> {
  const ator = await exigirGestaoLocal(
    autorizacao,
    deps,
    "Sem permissão para gerenciar agendamentos.",
  );
  const existente = await carregarSlotPorId(deps.pool, ator, slotId);

  if (!corpo || typeof corpo !== "object" || !Object.hasOwn(corpo, "pacienteId")) {
    throw new ErroHttp(400, "Selecione um paciente para agendar.");
  }
  const bruto = (corpo as { pacienteId?: unknown }).pacienteId;
  let pacienteId: string | null = null;
  if (bruto !== null && bruto !== "") {
    if (typeof bruto !== "string" || !UUID.test(bruto.trim())) {
      throw new ErroHttp(400, "Paciente inválido.");
    }
    pacienteId = bruto.trim();
    const pacRes = await deps.pool.query<{ id: string; situacao: string }>(
      `select id, situacao from paciente where id = $1 and cliente_id = $2`,
      [pacienteId, existente.clienteId],
    );
    const pac = pacRes.rows[0];
    if (!pac) {
      throw new ErroHttp(404, "Paciente não encontrado.");
    }
    if (pac.situacao !== "ativo") {
      throw new ErroHttp(400, "Não é possível agendar um paciente inativo.");
    }
  }

  await deps.pool.query(
    `update agendamento_slot
        set paciente_id = $1,
            atualizado_em = now()
      where id = $2`,
    [pacienteId, existente.id],
  );
  await deps.pool.query(
    `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo)
     values ($1, now(), $2, 'agendamento_slot', $3, 'agendar-paciente', 'paciente_id', $4, $5)`,
    [randomUUID(), ator.usuarioId, existente.id, existente.pacienteId, pacienteId],
  );

  return carregarSlotPorId(deps.pool, ator, existente.id);
}
