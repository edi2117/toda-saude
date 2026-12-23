import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import {
  type AtorGestao,
  type Dependencias,
  escopoDoCliente,
  exigirGestaoLocal,
} from "../auth/guard.ts";
import { obterPaciente, type Paciente } from "./paciente.service.ts";

const SEM_PERMISSAO = "Sem permissão para gerenciar pacientes.";
const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SinalVitalPaciente = {
  id: string;
  pressaoSistolica: number;
  pressaoDiastolica: number;
  frequenciaCardiaca: number;
  temperatura: number;
  spo2: number;
  peso: number;
  altura: number | null;
  frequenciaRespiratoria: number | null;
  medidoEm: string;
};

export type RegistroClinicoPaciente = {
  id: string;
  tipo: "consulta" | "cirurgia" | "exame" | "emergencia";
  condicao: string | null;
  descricao: string;
  profissional: string;
  dataEvento: string;
};

export type MedicamentoPaciente = {
  id: string;
  nome: string;
  dosagem: string;
  frequencia: string;
  inicio: string;
  fim: string | null;
  prescritor: string;
};

export type AlergiaPaciente = {
  id: string;
  alergeno: string;
  reacao: string;
  severidade: "leve" | "moderada" | "grave";
};

export type HistoricoFamiliarPaciente = {
  id: string;
  parentesco: string;
  condicao: string;
  observacoes: string | null;
};

export type ProcedimentoPaciente = {
  id: string;
  nome: string;
  descricao: string;
  dataProcedimento: string;
};

export type ProntuarioPaciente = {
  paciente: Paciente;
  temDadosClinicos: boolean;
  sinaisVitais: SinalVitalPaciente[];
  registrosClinicos: RegistroClinicoPaciente[];
  medicamentos: MedicamentoPaciente[];
  alergias: AlergiaPaciente[];
  historicoFamiliar: HistoricoFamiliarPaciente[];
  procedimentos: ProcedimentoPaciente[];
};

async function temRegistrosClinicos(pool: Pool | PoolClient, pacienteId: string): Promise<boolean> {
  const r = await pool.query<{ n: number }>(
    `select (
       (select count(*)::int from paciente_sinal_vital where paciente_id = $1) +
       (select count(*)::int from paciente_registro_clinico where paciente_id = $1) +
       (select count(*)::int from paciente_medicamento where paciente_id = $1) +
       (select count(*)::int from paciente_alergia where paciente_id = $1) +
       (select count(*)::int from paciente_historico_familiar where paciente_id = $1) +
       (select count(*)::int from paciente_procedimento where paciente_id = $1)
     ) as n`,
    [pacienteId],
  );
  return Number(r.rows[0]?.n ?? 0) > 0;
}

export async function carregarProntuarioPorId(
  pool: Pool,
  paciente: Paciente,
): Promise<ProntuarioPaciente> {
  const [vitais, registros, medicamentos, alergias, familiares, procedimentos] = await Promise.all([
    pool.query<{
      id: string;
      pressao_sistolica: number;
      pressao_diastolica: number;
      frequencia_cardiaca: number;
      temperatura: string;
      spo2: number;
      peso: string;
      altura: string | null;
      frequencia_respiratoria: number | null;
      medido_em: string;
    }>(
      `select id, pressao_sistolica, pressao_diastolica, frequencia_cardiaca,
              temperatura::text, spo2, peso::text, altura::text, frequencia_respiratoria,
              to_char(medido_em, 'YYYY-MM-DD') as medido_em
       from paciente_sinal_vital where paciente_id = $1
       order by medido_em desc, criado_em desc`,
      [paciente.id],
    ),
    pool.query<{
      id: string;
      tipo: RegistroClinicoPaciente["tipo"];
      condicao: string | null;
      descricao: string;
      profissional: string;
      data_evento: string;
    }>(
      `select id, tipo, condicao, descricao, profissional,
              to_char(data_evento, 'YYYY-MM-DD') as data_evento
       from paciente_registro_clinico where paciente_id = $1
       order by data_evento desc, criado_em desc`,
      [paciente.id],
    ),
    pool.query<{
      id: string;
      nome: string;
      dosagem: string;
      frequencia: string;
      inicio: string;
      fim: string | null;
      prescritor: string;
    }>(
      `select id, nome, dosagem, frequencia,
              to_char(inicio, 'YYYY-MM-DD') as inicio,
              to_char(fim, 'YYYY-MM-DD') as fim,
              prescritor
       from paciente_medicamento where paciente_id = $1
       order by inicio desc, criado_em desc`,
      [paciente.id],
    ),
    pool.query<{
      id: string;
      alergeno: string;
      reacao: string;
      severidade: AlergiaPaciente["severidade"];
    }>(
      `select id, alergeno, reacao, severidade
       from paciente_alergia where paciente_id = $1
       order by criado_em desc`,
      [paciente.id],
    ),
    pool.query<{
      id: string;
      parentesco: string;
      condicao: string;
      observacoes: string | null;
    }>(
      `select id, parentesco, condicao, observacoes
       from paciente_historico_familiar where paciente_id = $1
       order by criado_em desc`,
      [paciente.id],
    ),
    pool.query<{
      id: string;
      nome: string;
      descricao: string;
      data_procedimento: string;
    }>(
      `select id, nome, descricao, to_char(data_procedimento, 'YYYY-MM-DD') as data_procedimento
       from paciente_procedimento where paciente_id = $1
       order by data_procedimento desc, criado_em desc`,
      [paciente.id],
    ),
  ]);

  const sinaisVitais: SinalVitalPaciente[] = vitais.rows.map((l) => ({
    id: l.id,
    pressaoSistolica: l.pressao_sistolica,
    pressaoDiastolica: l.pressao_diastolica,
    frequenciaCardiaca: l.frequencia_cardiaca,
    temperatura: Number(l.temperatura),
    spo2: l.spo2,
    peso: Number(l.peso),
    altura: l.altura == null ? null : Number(l.altura),
    frequenciaRespiratoria: l.frequencia_respiratoria,
    medidoEm: l.medido_em,
  }));
  const registrosClinicos: RegistroClinicoPaciente[] = registros.rows.map((l) => ({
    id: l.id,
    tipo: l.tipo,
    condicao: l.condicao,
    descricao: l.descricao,
    profissional: l.profissional,
    dataEvento: l.data_evento,
  }));
  const meds: MedicamentoPaciente[] = medicamentos.rows.map((l) => ({
    id: l.id,
    nome: l.nome,
    dosagem: l.dosagem,
    frequencia: l.frequencia,
    inicio: l.inicio,
    fim: l.fim,
    prescritor: l.prescritor,
  }));
  const aler: AlergiaPaciente[] = alergias.rows.map((l) => ({
    id: l.id,
    alergeno: l.alergeno,
    reacao: l.reacao,
    severidade: l.severidade,
  }));
  const fam: HistoricoFamiliarPaciente[] = familiares.rows.map((l) => ({
    id: l.id,
    parentesco: l.parentesco,
    condicao: l.condicao,
    observacoes: l.observacoes,
  }));
  const procs: ProcedimentoPaciente[] = procedimentos.rows.map((l) => ({
    id: l.id,
    nome: l.nome,
    descricao: l.descricao,
    dataProcedimento: l.data_procedimento,
  }));

  const temDadosClinicos =
    sinaisVitais.length +
      registrosClinicos.length +
      meds.length +
      aler.length +
      fam.length +
      procs.length >
    0;

  return {
    paciente,
    temDadosClinicos,
    sinaisVitais,
    registrosClinicos: registrosClinicos,
    medicamentos: meds,
    alergias: aler,
    historicoFamiliar: fam,
    procedimentos: procs,
  };
}

async function inserirDemo(cliente: PoolClient, pacienteId: string): Promise<void> {
  const vitais = [
    [128, 82, 76, 36.6, 98, 72.5, 165.0, 16, "2025-07-01"],
    [130, 84, 78, 36.7, 97, 72.8, 165.0, 16, "2025-08-01"],
    [126, 80, 74, 36.5, 98, 72.2, 165.0, 15, "2025-09-01"],
    [132, 86, 80, 36.8, 96, 73.1, 165.0, 17, "2025-10-01"],
    [124, 78, 72, 36.4, 99, 71.9, 165.0, 14, "2025-11-01"],
    [122, 76, 70, 36.5, 98, 71.5, 165.0, 15, "2025-12-01"],
  ] as const;
  for (const v of vitais) {
    await cliente.query(
      `insert into paciente_sinal_vital (
         id, paciente_id, pressao_sistolica, pressao_diastolica, frequencia_cardiaca,
         temperatura, spo2, peso, altura, frequencia_respiratoria, medido_em
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::date)`,
      [randomUUID(), pacienteId, v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8]],
    );
  }

  const registros: [RegistroClinicoPaciente["tipo"], string | null, string, string, string][] = [
    ["consulta", "Hipertensão", "Acompanhamento de pressão arterial.", "Dra. Ana Souza", "2025-06-10"],
    ["consulta", "Diabetes", "Ajuste de metformina e orientação alimentar.", "Dr. Paulo Lima", "2025-06-20"],
    ["exame", "Hemograma", "Hemograma completo sem alterações relevantes.", "Lab. Central", "2025-07-05"],
    ["exame", "Glicemia", "Glicemia de jejum 108 mg/dL.", "Lab. Central", "2025-07-05"],
    ["consulta", null, "Retorno pós-exame; reforço de adesão.", "Dra. Ana Souza", "2025-07-15"],
    ["emergencia", "Cefaleia", "Atendimento de urgência por cefaleia intensa.", "Dr. Carlos Mota", "2025-08-02"],
    ["consulta", "Hipertensão", "PA controlada; manter anti-hipertensivo.", "Dra. Ana Souza", "2025-08-18"],
    ["exame", "ECG", "ECG em ritmo sinusal.", "Cardio UBS", "2025-08-25"],
    ["consulta", "Dislipidemia", "Orientação sobre dieta e atividade física.", "Dr. Paulo Lima", "2025-09-08"],
    ["cirurgia", null, "Remoção de cisto sebáceo (ambulatorial).", "Dr. Renato Dias", "2025-09-20"],
    ["consulta", "Pós-cirúrgico", "Ferida cicatrizada sem sinais de infecção.", "Dr. Renato Dias", "2025-09-27"],
    ["exame", "Colesterol", "LDL 132 mg/dL; HDL 48 mg/dL.", "Lab. Central", "2025-10-10"],
    ["consulta", "Hipertensão", "Troca de horário da medicação matinal.", "Dra. Ana Souza", "2025-10-22"],
    ["exame", "Creatinina", "Função renal preservada.", "Lab. Central", "2025-11-05"],
    ["consulta", "Geral", "Avaliação anual; vacinas em dia.", "Dra. Ana Souza", "2025-11-18"],
    ["consulta", "Hipertensão", "PA estável; próximo retorno em 3 meses.", "Dra. Ana Souza", "2025-12-05"],
  ];
  for (const r of registros) {
    await cliente.query(
      `insert into paciente_registro_clinico (
         id, paciente_id, tipo, condicao, descricao, profissional, data_evento
       ) values ($1,$2,$3,$4,$5,$6,$7::date)`,
      [randomUUID(), pacienteId, r[0], r[1], r[2], r[3], r[4]],
    );
  }

  const medicamentos: [string, string, string, string, string | null, string][] = [
    ["Losartana", "50 mg", "1x ao dia", "2024-01-10", null, "Dra. Ana Souza"],
    ["Metformina", "850 mg", "2x ao dia", "2024-03-01", null, "Dr. Paulo Lima"],
    ["Sinvastatina", "20 mg", "1x à noite", "2024-06-15", null, "Dr. Paulo Lima"],
    ["Omeprazol", "20 mg", "1x ao dia em jejum", "2025-09-01", "2025-10-01", "Dra. Ana Souza"],
  ];
  for (const m of medicamentos) {
    await cliente.query(
      `insert into paciente_medicamento (
         id, paciente_id, nome, dosagem, frequencia, inicio, fim, prescritor
       ) values ($1,$2,$3,$4,$5,$6::date,$7::date,$8)`,
      [randomUUID(), pacienteId, m[0], m[1], m[2], m[3], m[4], m[5]],
    );
  }

  const alergias: [string, string, AlergiaPaciente["severidade"]][] = [
    ["Dipirona", "Urticária e prurido", "moderada"],
    ["Penicilina", "Edema de glote (relato)", "grave"],
  ];
  for (const a of alergias) {
    await cliente.query(
      `insert into paciente_alergia (id, paciente_id, alergeno, reacao, severidade)
       values ($1,$2,$3,$4,$5)`,
      [randomUUID(), pacienteId, a[0], a[1], a[2]],
    );
  }

  const familiares: [string, string, string | null][] = [
    ["Pai", "Infarto agudo do miocárdio", "Aos 62 anos"],
    ["Mãe", "Diabetes tipo 2", null],
    ["Irmão", "Hipertensão", "Diagnóstico aos 40 anos"],
  ];
  for (const f of familiares) {
    await cliente.query(
      `insert into paciente_historico_familiar (id, paciente_id, parentesco, condicao, observacoes)
       values ($1,$2,$3,$4,$5)`,
      [randomUUID(), pacienteId, f[0], f[1], f[2]],
    );
  }

  const procedimentos: [string, string, string][] = [
    ["Vacina influenza", "Dose anual aplicada na UBS.", "2025-04-12"],
    ["Eletrocardiograma", "ECG de rotina sem alterações.", "2025-08-25"],
    ["Retirada de ponto", "Após procedimento ambulatorial.", "2025-09-28"],
  ];
  for (const p of procedimentos) {
    await cliente.query(
      `insert into paciente_procedimento (id, paciente_id, nome, descricao, data_procedimento)
       values ($1,$2,$3,$4,$5::date)`,
      [randomUUID(), pacienteId, p[0], p[1], p[2]],
    );
  }
}

export async function popularProntuarioDemoIdempotente(
  pool: Pool,
  pacienteId: string,
): Promise<void> {
  const cliente = await pool.connect();
  try {
    await cliente.query("begin");
    const lock = await cliente.query("select id from paciente where id = $1 for update", [pacienteId]);
    if (!lock.rows[0]) throw new ErroHttp(404, "Paciente não encontrado.");
    if (!(await temRegistrosClinicos(cliente, pacienteId))) {
      await inserirDemo(cliente, pacienteId);
    }
    await cliente.query("commit");
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // transação já encerrada
    }
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(503, "Não foi possível carregar os dados de demonstração.");
  } finally {
    cliente.release();
  }
}

export async function obterProntuarioGestao(
  autorizacao: string | undefined,
  id: string,
  deps: Dependencias,
  atorRecebido?: AtorGestao,
): Promise<ProntuarioPaciente> {
  const paciente = await obterPaciente(autorizacao, id, deps, atorRecebido);
  return carregarProntuarioPorId(deps.pool, paciente);
}

export async function semearProntuarioGestao(
  autorizacao: string | undefined,
  id: string,
  deps: Dependencias,
  atorRecebido?: AtorGestao,
): Promise<ProntuarioPaciente> {
  const ator = atorRecebido ?? (await exigirGestaoLocal(autorizacao, deps, SEM_PERMISSAO));
  if (!REGEX_UUID.test(id)) throw new ErroHttp(404, "Paciente não encontrado.");
  const valores: unknown[] = [id];
  const escopo = escopoDoCliente(ator, "paciente", valores);
  const where = escopo ? `id = $1 and ${escopo}` : "id = $1";
  const existe = await deps.pool.query(
    `select id from paciente where ${where}`,
    valores,
  );
  if (!existe.rows[0]) throw new ErroHttp(404, "Paciente não encontrado.");
  await popularProntuarioDemoIdempotente(deps.pool, id);
  const paciente = await obterPaciente(autorizacao, id, deps, ator);
  return carregarProntuarioPorId(deps.pool, paciente);
}
