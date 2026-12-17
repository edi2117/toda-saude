import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { after, before, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import type { Pool } from "pg";
import {
  corpoAgendamento,
  corpoBloqueio,
  corpoCancelamento,
  corpoExpediente,
  corpoPacienteRapido,
  corpoProfissional,
  corpoReagendamento,
} from "../../../packages/contracts/src/index.ts";
import {
  criarBloqueio,
  listarProfissionaisDaUnidade,
  obterAgenda,
  obterExpediente,
  removerBloqueio,
  salvarExpediente,
  travarAgenda,
} from "../src/atendimento/agenda.ts";
import {
  cancelarConsulta,
  marcarConsulta,
  reagendarConsulta,
} from "../src/atendimento/agendamentos.ts";
import { exigirEquipe } from "../src/atendimento/equipe.ts";
import { carregarEsquemasAgenda } from "../src/atendimento/esquemas.ts";
import { horariosDoExpediente, livres, motivoDeRecusa } from "../src/atendimento/horarios.ts";
import {
  buscarPacientes,
  cadastrarPacienteRapido,
  listarConsultasDoPaciente,
} from "../src/atendimento/pacientes.ts";
import { ErroHttp } from "../src/auth/erro.ts";
import type { IdentidadeToken, PortasAutenticacao } from "../src/auth/portas.ts";
import { migrar } from "../src/db/migrate.ts";
import { criarPool } from "../src/db/pool.ts";
import { criarProfissional } from "../src/profissionais/criar.ts";
import {
  atualizarProfissional,
  listarProfissionais,
  obterProfissional,
} from "../src/profissionais/profissionais.service.ts";

const PREFIXO = "teste-agenda-";
const GESTAO = "Bearer gestao";

let pool: Pool;
let sequencia = 0;
const tokens = new Map<string, IdentidadeToken>();
const loginsApagados: string[] = [];
const loginsAtualizados: string[] = [];

const portas: PortasAutenticacao = {
  async verificarToken(token) {
    return tokens.get(token) ?? null;
  },
  async lerUsuario() {
    throw new Error("admin indisponível");
  },
  async criarUsuario() {
    return { id: `${PREFIXO}${randomUUID()}` };
  },
  async apagarUsuario(id) {
    loginsApagados.push(id);
  },
  async atualizarLogin(pedido) {
    loginsAtualizados.push(pedido.id);
  },
  async definirSenhaTemporaria() {
    throw new Error("não usado");
  },
  async lerAcoesRequeridas() {
    return [];
  },
};

function bancoDoTeste(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Defina DATABASE_URL com um banco próprio para este teste.");
  if (new URL(url).pathname === "/todasaude") {
    throw new Error("Este teste não roda no banco todasaude.");
  }
  return url;
}

function cpfDeTeste(numero: number): string {
  const base = String(700_000_000 + numero);
  const digito = (parcial: string) => {
    const soma = [...parcial].reduce(
      (total, atual, posicao) => total + Number(atual) * (parcial.length + 1 - posicao),
      0,
    );
    return String(((soma * 10) % 11) % 10);
  };
  const primeiro = digito(base);
  return base + primeiro + digito(base + primeiro);
}

async function criarUnidadeDeTeste(nome: string): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `insert into unidade (id, nome, endereco, telefone, email, horario_de_funcionamento)
     values ($1, $2, 'Rua X, 10', '51999999999', $3, 'segunda a sexta')`,
    [id, nome, `${PREFIXO}${id}@saude.local`],
  );
  return id;
}

function fichaProfissional(campos: Record<string, unknown> = {}) {
  sequencia += 1;
  return {
    nome: "Ana Agenda",
    email: `${PREFIXO}${sequencia}@exemplo.com`,
    cbo: "225130",
    numeroConselho: `73${sequencia}`,
    ufConselho: "RS",
    unidade: "",
    cpf: cpfDeTeste(sequencia),
    nascimento: "1990-01-15",
    sexo: "feminino",
    telefone: "51999999999",
    ...campos,
  };
}

async function criarProfissionalDeTeste(campos: Record<string, unknown> = {}) {
  const corpo = fichaProfissional(campos);
  const resposta = await criarProfissional(
    { autorizacao: GESTAO, corpo },
    { pool, portas },
    corpoProfissional,
  );
  return { id: resposta.id, corpo, resposta };
}

function editar(id: string, corpo: unknown, banco: Pool = pool) {
  return atualizarProfissional(
    { autorizacao: GESTAO, id, corpo },
    { pool: banco, portas },
    corpoProfissional,
  );
}

async function vinculoDe(id: string): Promise<string | null> {
  const linhas = await pool.query("select unidade_id from profissional where id = $1", [id]);
  return linhas.rows[0].unidade_id;
}

async function auditoriasDoVinculo(id: string) {
  const linhas = await pool.query(
    `select a.acao, a.valor_anterior as anterior, a.valor_novo as novo, u.conta_id as autor
     from auditoria a join usuario u on u.id = a.autor_id
     where a.ficha = 'profissional' and a.ficha_id = $1 and a.campo = 'unidadeId'
     order by a.quando`,
    [id],
  );
  return linhas.rows;
}

function poolSemAuditoria(): Pool {
  return {
    query: pool.query.bind(pool),
    async connect() {
      const cliente = await pool.connect();
      return {
        async query(sql: string, valores?: unknown[]) {
          if (sql.includes("insert into auditoria")) throw new Error("auditoria fora");
          return cliente.query(sql, valores);
        },
        release: () => cliente.release(),
      };
    },
  } as unknown as Pool;
}

async function limpar() {
  const unidades = "(select id from unidade where email like $1)";
  const daEquipe = `(select p.id from profissional p join usuario u on u.id = p.usuario_id
                     where u.conta_id like $1)`;
  for (const sql of [
    `delete from agendamento where unidade_id in ${unidades}`,
    `delete from agenda_bloqueio where profissional_id in ${daEquipe}`,
    `delete from agenda_expediente where profissional_id in ${daEquipe}`,
    `delete from paciente where unidade_id in ${unidades} or nome like $1`,
  ]) {
    await pool.query(sql, [`${PREFIXO}%`]);
  }
  await pool.query(
    `delete from auditoria where autor_id in (select id from usuario where conta_id like $1)`,
    [`${PREFIXO}%`],
  );
  await pool.query(
    "delete from profissional where usuario_id in (select id from usuario where conta_id like $1)",
    [`${PREFIXO}%`],
  );
  await pool.query("delete from usuario where conta_id like $1", [`${PREFIXO}%`]);
  await pool.query("delete from unidade where email like $1", [`${PREFIXO}%`]);
}

before(async () => {
  pool = criarPool(bancoDoTeste());
  tokens.set("gestao", {
    sub: `${PREFIXO}gestao`,
    email: `${PREFIXO}gestao@todasaude.local`,
    name: "Gestão Agenda",
    papeis: ["gestao"],
  });
  await migrar(pool);
  await migrar(pool);
  await limpar();
});

after(async () => {
  if (!pool) return;
  try {
    await limpar();
  } finally {
    await pool.end();
  }
});

test("criar profissional grava o vínculo quando o nome casa com uma só unidade", async () => {
  const unidade = await criarUnidadeDeTeste("UBS Agenda São José");
  const { id, resposta } = await criarProfissionalDeTeste({ unidade: "  ubs agenda SAO JOSÉ " });

  assert.equal(await vinculoDe(id), unidade);
  assert.deepEqual(await auditoriasDoVinculo(id), [
    { acao: "criar", anterior: null, novo: unidade, autor: `${PREFIXO}gestao` },
  ]);
  assert.equal("unidadeId" in resposta, false);
  assert.equal("unidade_id" in resposta, false);
});

test("nome ambíguo, inexistente ou vazio grava vínculo nulo sem auditoria", async () => {
  await criarUnidadeDeTeste("UBS Agenda Repetida");
  await criarUnidadeDeTeste("ubs agenda repetída");
  for (const unidade of ["UBS Agenda Repetida", "UBS Agenda Que Não Existe", ""]) {
    const { id } = await criarProfissionalDeTeste({ unidade });
    assert.equal(await vinculoDe(id), null, unidade);
    assert.deepEqual(await auditoriasDoVinculo(id), [], unidade);
  }
});

test("editar troca, perde e refaz o vínculo, com cada mudança auditada", async () => {
  const norte = await criarUnidadeDeTeste("UBS Agenda Norte");
  const sul = await criarUnidadeDeTeste("UBS Agenda Sul");
  const { id, corpo } = await criarProfissionalDeTeste({ unidade: "UBS Agenda Norte" });

  const editada = await editar(id, { ...corpo, unidade: "UBS Agenda Sul" });
  assert.equal(await vinculoDe(id), sul);
  await editar(id, { ...corpo, unidade: "UBS Agenda Fantasma" });
  assert.equal(await vinculoDe(id), null);
  await editar(id, { ...corpo, unidade: "UBS Agenda Norte" });
  assert.equal(await vinculoDe(id), norte);

  const autor = `${PREFIXO}gestao`;
  assert.deepEqual(await auditoriasDoVinculo(id), [
    { acao: "criar", anterior: null, novo: norte, autor },
    { acao: "editar", anterior: norte, novo: sul, autor },
    { acao: "editar", anterior: sul, novo: null, autor },
    { acao: "editar", anterior: null, novo: norte, autor },
  ]);

  const aberta = await obterProfissional(GESTAO, id, { pool, portas });
  const naLista = (await listarProfissionais(GESTAO, { pool, portas })).find(
    (item) => item.id === id,
  );
  assert.ok(naLista);
  for (const resposta of [editada, aberta, naLista]) {
    assert.equal("unidadeId" in resposta, false);
    assert.equal("unidade_id" in resposta, false);
  }
});

test("ficha sem vínculo é resolvida ao salvar, mesmo com o texto igual", async () => {
  const { id, corpo } = await criarProfissionalDeTeste({ unidade: "UBS Agenda Tardia" });
  assert.equal(await vinculoDe(id), null);
  const unidade = await criarUnidadeDeTeste("UBS Agenda Tardia");
  await editar(id, corpo);
  assert.equal(await vinculoDe(id), unidade);
});

test("renomear a unidade não muda o vínculo, nem quando outra herda o nome", async () => {
  const unidade = await criarUnidadeDeTeste("UBS Agenda Antiga");
  const { id, corpo } = await criarProfissionalDeTeste({ unidade: "UBS Agenda Antiga" });
  await pool.query("update unidade set nome = 'UBS Agenda Nova' where id = $1", [unidade]);
  assert.equal(await vinculoDe(id), unidade);

  await criarUnidadeDeTeste("UBS Agenda Antiga");
  await editar(id, { ...corpo, nome: "Ana Renomeada" });
  assert.equal(await vinculoDe(id), unidade);
  assert.equal((await auditoriasDoVinculo(id)).length, 1);
});

test("se a auditoria do vínculo falha, o vínculo não fica gravado", async () => {
  const unidade = await criarUnidadeDeTeste("UBS Agenda Auditada");
  const recusado = fichaProfissional({ unidade: "UBS Agenda Auditada" });
  const apagadosAntes = loginsApagados.length;
  await assert.rejects(
    criarProfissional(
      { autorizacao: GESTAO, corpo: recusado },
      { pool: poolSemAuditoria(), portas },
      corpoProfissional,
    ),
    (erro) => erro instanceof ErroHttp && erro.status === 502,
  );
  const gravado = await pool.query("select id from usuario where email = $1", [recusado.email]);
  assert.equal(gravado.rowCount, 0);
  assert.equal(loginsApagados.length, apagadosAntes + 1);

  const { id, corpo } = await criarProfissionalDeTeste({ unidade: "UBS Agenda Outra" });
  const atualizadosAntes = loginsAtualizados.length;
  await assert.rejects(
    editar(id, { ...corpo, unidade: "UBS Agenda Auditada" }, poolSemAuditoria()),
    /auditoria fora/,
  );
  assert.equal(await vinculoDe(id), null);
  assert.equal(loginsAtualizados.length, atualizadosAntes);

  await editar(id, { ...corpo, unidade: "UBS Agenda Auditada" });
  assert.equal(await vinculoDe(id), unidade);
});

// 2027-01-04 é segunda-feira
const SEGUNDA = { diaSemana: 1, inicio: "08:00", fim: "10:00" };

test("horariosDoExpediente só devolve bloco que cabe inteiro", () => {
  assert.deepEqual(horariosDoExpediente([SEGUNDA], "2027-01-04", "2027-01-05"), [
    "2027-01-04T08:00",
    "2027-01-04T08:30",
    "2027-01-04T09:00",
    "2027-01-04T09:30",
  ]);
  const curto = { diaSemana: 1, inicio: "08:00", fim: "08:20" };
  assert.deepEqual(horariosDoExpediente([curto], "2027-01-04", "2027-01-05"), []);
  assert.deepEqual(horariosDoExpediente([SEGUNDA], "2027-01-05", "2027-01-11"), []);
  assert.deepEqual(horariosDoExpediente([], "2027-01-04", "2027-01-11"), []);
});

test("horariosDoExpediente ordena o intervalo duplo do dia", () => {
  const tarde = { diaSemana: 1, inicio: "13:00", fim: "14:00" };
  const manha = { diaSemana: 1, inicio: "11:30", fim: "12:00" };
  assert.deepEqual(horariosDoExpediente([tarde, manha], "2027-01-04", "2027-01-05"), [
    "2027-01-04T11:30",
    "2027-01-04T13:00",
    "2027-01-04T13:30",
  ]);
});

test("horariosDoExpediente trata domingo como 0 e atravessa mês e ano", () => {
  const domingo = { diaSemana: 0, inicio: "08:00", fim: "08:30" };
  assert.deepEqual(horariosDoExpediente([domingo], "2027-01-25", "2027-02-08"), [
    "2027-01-31T08:00",
    "2027-02-07T08:00",
  ]);
  const todoDia = [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({
    diaSemana,
    inicio: "23:00",
    fim: "23:30",
  }));
  assert.deepEqual(horariosDoExpediente(todoDia, "2026-12-31", "2027-01-02"), [
    "2026-12-31T23:00",
    "2027-01-01T23:00",
  ]);
  assert.deepEqual(horariosDoExpediente(todoDia, "2028-02-28", "2028-03-01"), [
    "2028-02-28T23:00",
    "2028-02-29T23:00",
  ]);
});

test("livres tira bloqueado, ocupado e o que não é futuro", () => {
  const base = {
    intervalos: [SEGUNDA],
    bloqueios: [],
    ocupados: [],
    de: "2027-01-04",
    ate: "2027-01-05",
    agora: "2027-01-01T00:00",
  };
  assert.deepEqual(
    livres({ ...base, bloqueios: [{ inicio: "2027-01-04T08:30", fim: "2027-01-04T09:00" }] }),
    ["2027-01-04T08:00", "2027-01-04T09:00", "2027-01-04T09:30"],
  );
  assert.deepEqual(
    livres({ ...base, bloqueios: [{ inicio: "2027-01-04T08:45", fim: "2027-01-04T09:15" }] }),
    ["2027-01-04T08:00", "2027-01-04T09:30"],
  );
  assert.deepEqual(livres({ ...base, ocupados: ["2027-01-04T08:00"] }), [
    "2027-01-04T08:30",
    "2027-01-04T09:00",
    "2027-01-04T09:30",
  ]);
  assert.deepEqual(livres({ ...base, agora: "2027-01-04T09:00" }), ["2027-01-04T09:30"]);
});

test("livres respeita bloqueio de vários dias", () => {
  const todoDia = [1, 2, 3, 4].map((diaSemana) => ({ diaSemana, inicio: "08:00", fim: "09:00" }));
  assert.deepEqual(
    livres({
      intervalos: todoDia,
      bloqueios: [{ inicio: "2027-01-04T08:30", fim: "2027-01-07T08:30" }],
      ocupados: [],
      de: "2027-01-04",
      ate: "2027-01-11",
      agora: "2027-01-01T00:00",
    }),
    ["2027-01-04T08:00", "2027-01-07T08:30"],
  );
});

test("motivoDeRecusa diz por que o horário não serve", () => {
  const agenda = {
    intervalos: [SEGUNDA, { diaSemana: 4, inicio: "23:00", fim: "23:30" }],
    bloqueios: [{ inicio: "2027-01-04T09:00", fim: "2027-01-04T09:30" }],
    agora: "2027-01-04T08:00",
  };
  assert.equal(motivoDeRecusa("2027-01-04T07:30", agenda), "passado");
  assert.equal(motivoDeRecusa("2027-01-04T08:00", agenda), "passado");
  assert.equal(motivoDeRecusa("2027-01-04T08:30", agenda), null);
  assert.equal(motivoDeRecusa("2027-01-04T09:00", agenda), "bloqueado");
  assert.equal(motivoDeRecusa("2027-01-04T09:30", agenda), null);
  assert.equal(motivoDeRecusa("2027-01-04T10:00", agenda), "fora_do_expediente");
  assert.equal(motivoDeRecusa("2027-01-05T08:30", agenda), "fora_do_expediente");
  assert.equal(motivoDeRecusa("2027-12-30T23:00", agenda), null);
  assert.equal(motivoDeRecusa("2026-12-31T23:00", agenda), "passado");
});

type Esquema = {
  safeParse(valor: unknown): {
    success: boolean;
    data?: unknown;
    error?: { issues: { message: string }[] };
  };
};

function recusa(esquema: Esquema, valor: unknown, mensagem: string) {
  const lido = esquema.safeParse(valor);
  const caso = JSON.stringify(valor)?.slice(0, 200);
  assert.equal(lido.success, false, caso);
  assert.equal(lido.error?.issues[0]?.message, mensagem, caso);
}

const MOMENTOS_INVALIDOS = [
  undefined,
  null,
  20270104,
  "2027-01-04",
  "2027-01-04T09:15",
  "2027-01-04T24:00",
  "2027-01-04T09:00:00",
  "2027-02-30T09:00",
];

test("corpoPacienteRapido normaliza o que aceita e recusa com a mensagem certa", () => {
  const valido = {
    nome: " Rita Fictícia ",
    cpf: "529.982.247-25",
    nascimento: "1990-01-15",
    telefone: "(51) 99999-9999",
  };
  assert.deepEqual(corpoPacienteRapido.parse({ ...valido, unidadeId: "x" }), {
    nome: "Rita Fictícia",
    cpf: "52998224725",
    nascimento: "1990-01-15",
    telefone: "51999999999",
  });
  recusa(corpoPacienteRapido, undefined, "Preencha Nome.");
  recusa(corpoPacienteRapido, { ...valido, nome: " " }, "Preencha Nome.");
  recusa(
    corpoPacienteRapido,
    { ...valido, nome: "a".repeat(201) },
    "Nome aceita no máximo 200 caracteres.",
  );
  for (const cpf of [undefined, "", "52998224724", "11111111111"]) {
    recusa(corpoPacienteRapido, { ...valido, cpf }, "CPF inválido.");
  }
  recusa(corpoPacienteRapido, { ...valido, nascimento: undefined }, "Preencha Data de nascimento.");
  for (const nascimento of ["2023-02-29", "15/01/1990", "2999-01-01"]) {
    recusa(corpoPacienteRapido, { ...valido, nascimento }, "Data de nascimento inválida.");
  }
  for (const telefone of [undefined, "999999999", "519999999999"]) {
    recusa(corpoPacienteRapido, { ...valido, telefone }, "Telefone inválido.");
  }
});

test("corpoExpediente aceita vazio e intervalos que encostam, e recusa o resto", () => {
  const manha = { diaSemana: 1, inicio: "08:00", fim: "12:00" };
  const tarde = { diaSemana: 1, inicio: "12:00", fim: "17:00" };
  for (const intervalos of [[], [tarde, manha], [manha, { ...manha, diaSemana: 2 }]]) {
    assert.deepEqual(corpoExpediente.parse({ intervalos }), { intervalos });
  }
  const invalido = "Expediente inválido.";
  for (const corpo of [undefined, {}, { intervalos: "x" }, { intervalos: [null] }]) {
    recusa(corpoExpediente, corpo, invalido);
  }
  for (const campos of [
    { diaSemana: 7 },
    { diaSemana: -1 },
    { diaSemana: 1.5 },
    { diaSemana: "1" },
    { inicio: "08:15" },
    { fim: "24:00" },
    { fim: undefined },
  ]) {
    recusa(corpoExpediente, { intervalos: [{ ...manha, ...campos }] }, invalido);
  }
  const blocos = Array.from({ length: 43 }, (_, posicao) => {
    const hora = String(8 + (posicao % 7)).padStart(2, "0");
    return { diaSemana: Math.floor(posicao / 7), inicio: `${hora}:00`, fim: `${hora}:30` };
  });
  assert.equal(corpoExpediente.safeParse({ intervalos: blocos.slice(0, 42) }).success, true);
  recusa(corpoExpediente, { intervalos: blocos }, invalido);
  for (const fim of ["08:00", "07:30"]) {
    recusa(
      corpoExpediente,
      { intervalos: [{ ...manha, fim }] },
      "O fim tem que ser depois do início.",
    );
  }
  recusa(
    corpoExpediente,
    { intervalos: [tarde, { ...manha, fim: "12:30" }] },
    "Há intervalos sobrepostos no mesmo dia.",
  );
});

test("corpoBloqueio limita forma, ordem, duração e motivo", () => {
  const valido = { inicio: "2027-01-04T13:00", fim: "2027-01-04T17:00" };
  assert.deepEqual(corpoBloqueio.parse(valido), { ...valido, motivo: null });
  assert.equal(corpoBloqueio.parse({ ...valido, motivo: "  " }).motivo, null);
  assert.equal(corpoBloqueio.parse({ ...valido, motivo: null }).motivo, null);
  assert.equal(corpoBloqueio.parse({ ...valido, motivo: " Curso " }).motivo, "Curso");
  assert.equal(corpoBloqueio.safeParse({ ...valido, motivo: "a".repeat(200) }).success, true);

  recusa(corpoBloqueio, undefined, "Bloqueio inválido.");
  recusa(corpoBloqueio, { ...valido, motivo: 1 }, "Bloqueio inválido.");
  for (const momento of MOMENTOS_INVALIDOS) {
    recusa(corpoBloqueio, { ...valido, inicio: momento }, "Bloqueio inválido.");
    recusa(corpoBloqueio, { ...valido, fim: momento }, "Bloqueio inválido.");
  }
  for (const fim of ["2027-01-04T13:00", "2027-01-04T12:30"]) {
    recusa(corpoBloqueio, { ...valido, fim }, "O fim tem que ser depois do início.");
  }
  assert.equal(corpoBloqueio.safeParse({ ...valido, fim: "2028-01-05T13:00" }).success, true);
  recusa(
    corpoBloqueio,
    { ...valido, fim: "2028-01-05T13:30" },
    "O bloqueio aceita no máximo 366 dias.",
  );
  recusa(
    corpoBloqueio,
    { ...valido, motivo: "a".repeat(201) },
    "Motivo aceita no máximo 200 caracteres.",
  );
});

test("corpoAgendamento e corpoReagendamento têm uma recusa só", () => {
  const valido = {
    profissionalId: randomUUID(),
    pacienteId: randomUUID(),
    inicio: "2027-01-04T09:00",
  };
  assert.deepEqual(corpoAgendamento.parse(valido), valido);
  recusa(corpoAgendamento, undefined, "Agendamento inválido.");
  for (const id of [undefined, "", "123"]) {
    recusa(corpoAgendamento, { ...valido, profissionalId: id }, "Agendamento inválido.");
    recusa(corpoAgendamento, { ...valido, pacienteId: id }, "Agendamento inválido.");
  }
  assert.deepEqual(corpoReagendamento.parse({ inicio: valido.inicio }), { inicio: valido.inicio });
  recusa(corpoReagendamento, undefined, "Escolha um horário válido.");
  for (const inicio of MOMENTOS_INVALIDOS) {
    recusa(corpoAgendamento, { ...valido, inicio }, "Agendamento inválido.");
    recusa(corpoReagendamento, { inicio }, "Escolha um horário válido.");
  }
});

test("corpoCancelamento exige motivo de 3 a 500 caracteres", () => {
  assert.deepEqual(corpoCancelamento.parse({ motivo: " abc " }), { motivo: "abc" });
  assert.equal(corpoCancelamento.safeParse({ motivo: "a".repeat(500) }).success, true);
  for (const corpo of [undefined, {}, { motivo: 1 }, { motivo: "  ab  " }, { motivo: "😀a" }]) {
    recusa(corpoCancelamento, corpo, "Informe o motivo do cancelamento.");
  }
  recusa(
    corpoCancelamento,
    { motivo: "a".repeat(501) },
    "Motivo aceita no máximo 500 caracteres.",
  );
});

type Membro = { id: string; usuarioId: string; autorizacao: string };
type Operacao = (autorizacao: string | undefined, id: string) => Promise<unknown>;

function deps(banco: Pool = pool) {
  return { pool: banco, portas };
}

async function criarMembro(unidadeId: string | null, situacao = "ativo"): Promise<Membro> {
  const { id } = await criarProfissionalDeTeste();
  const linhas = await pool.query(
    `update usuario u set situacao = $2 from profissional p
     where p.id = $1 and u.id = p.usuario_id returning u.id, u.conta_id, u.email`,
    [id, situacao],
  );
  await pool.query("update profissional set unidade_id = $2 where id = $1", [id, unidadeId]);
  const { id: usuarioId, conta_id: sub, email } = linhas.rows[0];
  tokens.set(sub, { sub, email, name: "Ana Agenda", papeis: ["medicina"] });
  return { id, usuarioId, autorizacao: `Bearer ${sub}` };
}

async function criarEquipe() {
  const unidade = await criarUnidadeDeTeste(`UBS ${randomUUID()}`);
  return { unidade, ana: await criarMembro(unidade) };
}

async function criarPaciente(
  unidadeId: string | null,
  campos: { nome?: string; situacao?: string } = {},
) {
  sequencia += 1;
  const id = randomUUID();
  const cpf = cpfDeTeste(sequencia);
  const nome = campos.nome ?? `${PREFIXO}paciente ${sequencia}`;
  await pool.query(
    `insert into paciente (id, nome, nascimento, cpf, telefone, origem, situacao, unidade_id)
     values ($1, $2, '1980-05-20', $3, '51999999999', 'equipe', $4, $5)`,
    [id, nome, cpf, campos.situacao ?? "ativo", unidadeId],
  );
  return { id, nome, cpf };
}

async function inserirConsulta(consulta: {
  profissional: Membro;
  pacienteId: string;
  unidade: string;
  inicio: string;
  cancelada?: boolean;
}) {
  const id = randomUUID();
  const autor = consulta.profissional.usuarioId;
  await pool.query(
    `insert into agendamento (
       id, profissional_id, paciente_id, unidade_id, inicio, situacao,
       motivo_cancelamento, cancelado_em, cancelado_por, criado_por
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      id,
      consulta.profissional.id,
      consulta.pacienteId,
      consulta.unidade,
      consulta.inicio,
      consulta.cancelada ? "cancelado" : "agendado",
      consulta.cancelada ? "Desistiu" : null,
      consulta.cancelada ? new Date() : null,
      consulta.cancelada ? autor : null,
      autor,
    ],
  );
  return id;
}

function diaDaqui(dias: number): string {
  return new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);
}

function diaDaSemana(data: string): number {
  return new Date(`${data}T00:00:00Z`).getUTCDay();
}

async function esperarErro(acao: Promise<unknown>, status: number, mensagem?: string) {
  await assert.rejects(acao, (erro) => {
    assert.ok(erro instanceof ErroHttp, String(erro));
    assert.equal(erro.status, status, erro.message);
    if (mensagem !== undefined) assert.equal(erro.message, mensagem);
    return true;
  });
}

async function auditoriasDe(autor: Membro, ficha: string) {
  const linhas = await pool.query(
    `select ficha_id, acao, campo, valor_anterior as anterior, valor_novo as novo
     from auditoria where autor_id = $1 and ficha = $2 order by quando, id`,
    [autor.usuarioId, ficha],
  );
  return linhas.rows;
}

function buscar(autor: Membro, q: unknown, banco?: Pool) {
  return buscarPacientes(autor.autorizacao, { q }, deps(banco));
}

function cadastrar(autor: Membro, corpo: unknown, banco?: Pool) {
  return cadastrarPacienteRapido(
    { autorizacao: autor.autorizacao, corpo },
    deps(banco),
    corpoPacienteRapido,
  );
}

function gravarExpediente(autor: Membro, id: string, intervalos: unknown, banco?: Pool) {
  return salvarExpediente(
    { autorizacao: autor.autorizacao, id, corpo: { intervalos } },
    deps(banco),
    corpoExpediente,
  );
}

function bloquear(autor: Membro, id: string, corpo: unknown, banco?: Pool) {
  return criarBloqueio({ autorizacao: autor.autorizacao, id, corpo }, deps(banco), corpoBloqueio);
}

const NAO_ENCONTRADO = {
  profissional: "Profissional não encontrado.",
  paciente: "Paciente não encontrado.",
  bloqueio: "Bloqueio não encontrado.",
  consulta: "Consulta não encontrada.",
};

// Corpo inválido de propósito: a recusa de acesso tem que vir antes da validação.
const OPERACOES: { nome: string; recurso?: keyof typeof NAO_ENCONTRADO; chamar: Operacao }[] = [
  {
    nome: "GET profissionais",
    chamar: (autorizacao) => listarProfissionaisDaUnidade(autorizacao, deps()),
  },
  {
    nome: "POST pacientes/busca",
    chamar: (autorizacao) => buscarPacientes(autorizacao, undefined, deps()),
  },
  {
    nome: "POST pacientes",
    chamar: (autorizacao) =>
      cadastrarPacienteRapido({ autorizacao, corpo: undefined }, deps(), corpoPacienteRapido),
  },
  {
    nome: "GET pacientes/:id/agendamentos",
    recurso: "paciente",
    chamar: (autorizacao, id) => listarConsultasDoPaciente(autorizacao, id, deps()),
  },
  {
    nome: "GET profissionais/:id/expediente",
    recurso: "profissional",
    chamar: (autorizacao, id) => obterExpediente(autorizacao, id, deps()),
  },
  {
    nome: "PUT profissionais/:id/expediente",
    recurso: "profissional",
    chamar: (autorizacao, id) =>
      salvarExpediente({ autorizacao, id, corpo: { intervalos: [] } }, deps(), corpoExpediente),
  },
  {
    nome: "POST profissionais/:id/bloqueios",
    recurso: "profissional",
    chamar: (autorizacao, id) =>
      criarBloqueio(
        { autorizacao, id, corpo: { inicio: "2090-01-02T08:00", fim: "2090-01-02T09:00" } },
        deps(),
        corpoBloqueio,
      ),
  },
  {
    nome: "DELETE bloqueios/:id",
    recurso: "bloqueio",
    chamar: (autorizacao, id) => removerBloqueio(autorizacao, id, deps()),
  },
  {
    nome: "GET profissionais/:id/agenda",
    recurso: "profissional",
    chamar: (autorizacao, id) =>
      obterAgenda({ autorizacao, id, de: "2090-01-02", ate: "2090-01-09" }, deps()),
  },
  {
    nome: "POST agendamentos",
    chamar: (autorizacao) =>
      marcarConsulta({ autorizacao, corpo: undefined }, deps(), corpoAgendamento),
  },
  {
    nome: "POST agendamentos/:id/cancelar",
    recurso: "consulta",
    chamar: (autorizacao, id) =>
      cancelarConsulta({ autorizacao, id, corpo: { motivo: "Desistiu" } }, deps(), corpoCancelamento),
  },
  {
    nome: "POST agendamentos/:id/reagendar",
    recurso: "consulta",
    chamar: (autorizacao, id) =>
      reagendarConsulta(
        { autorizacao, id, corpo: { inicio: "2090-01-02T08:00" } },
        deps(),
        corpoReagendamento,
      ),
  },
];

test("toda operação recusa quem não é da equipe ativa de uma unidade", async () => {
  const { unidade } = await criarEquipe();
  const bloqueado = await criarMembro(unidade, "bloqueado");
  const pendente = await criarMembro(unidade, "convite_pendente");
  const semUnidade = await criarMembro(null);
  const cidadao = `${PREFIXO}cidadao-${randomUUID()}`;
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao)
     values ($1, $2, $3, 'Cid Adão', 'cidadao', 'ativo')`,
    [randomUUID(), cidadao, `${cidadao}@exemplo.com`],
  );
  tokens.set(cidadao, {
    sub: cidadao,
    email: `${cidadao}@exemplo.com`,
    name: "Cid Adão",
    papeis: ["cidadao"],
  });

  const recusas: [string | undefined, number, string][] = [
    [undefined, 401, "Sessão inválida."],
    ["Bearer desconhecido", 401, "Sessão inválida."],
    [GESTAO, 403, "Só a equipe da unidade usa a agenda."],
    [`Bearer ${cidadao}`, 403, "Só a equipe da unidade usa a agenda."],
    [bloqueado.autorizacao, 403, "Esta conta está inativa."],
    [pendente.autorizacao, 403, "Defina a sua senha antes de usar a agenda."],
    [
      semUnidade.autorizacao,
      403,
      "Sua ficha não está ligada a uma unidade cadastrada. Peça à gestão para corrigir a unidade e salvar.",
    ],
  ];
  assert.equal(OPERACOES.length, 12);
  for (const { nome, chamar } of OPERACOES) {
    for (const [autorizacao, status, mensagem] of recusas) {
      await test(`${nome}: ${mensagem}`, () =>
        esperarErro(chamar(autorizacao, randomUUID()), status, mensagem));
    }
  }
});

test("id de outra unidade, inexistente ou que não é uuid responde o mesmo 404", async () => {
  const { ana } = await criarEquipe();
  const outra = await criarEquipe();
  const dia = diaDaqui(10);
  const bloqueio = await bloquear(outra.ana, outra.ana.id, {
    inicio: `${dia}T08:00`,
    fim: `${dia}T09:00`,
  });
  const pacienteAlheio = await criarPaciente(outra.unidade);
  const alheios = {
    profissional: outra.ana.id,
    paciente: pacienteAlheio.id,
    bloqueio: String(bloqueio.id),
    consulta: await inserirConsulta({
      profissional: outra.ana,
      pacienteId: pacienteAlheio.id,
      unidade: outra.unidade,
      inicio: `${dia}T10:00`,
    }),
  };
  for (const { recurso, chamar } of OPERACOES) {
    if (!recurso) continue;
    for (const id of [alheios[recurso], randomUUID(), "123", "' or 1=1"]) {
      await esperarErro(chamar(ana.autorizacao, id), 404, NAO_ENCONTRADO[recurso]);
    }
  }
  assert.equal((await obterExpediente(outra.ana.autorizacao, outra.ana.id, deps())).bloqueios.length, 1);
});

test("renomear a unidade não tira o acesso nem troca a unidade da equipe", async () => {
  const { unidade, ana } = await criarEquipe();
  const nome = `UBS ${randomUUID()}`;
  await pool.query("update unidade set nome = $2 where id = $1", [unidade, nome]);
  await criarUnidadeDeTeste(nome);
  assert.deepEqual(await exigirEquipe(ana.autorizacao, deps()), {
    usuarioId: ana.usuarioId,
    profissionalId: ana.id,
    unidadeId: unidade,
    unidadeNome: nome,
  });
});

test("a lista traz os agendáveis e quem ainda tem consulta futura na unidade", async () => {
  const { unidade, ana } = await criarEquipe();
  const outra = await criarUnidadeDeTeste(`UBS ${randomUUID()}`);
  const pendente = await criarMembro(unidade, "convite_pendente");
  const bloqueadoComConsulta = await criarMembro(unidade, "bloqueado");
  const bloqueadoSemConsulta = await criarMembro(unidade, "bloqueado");
  const saiuComConsulta = await criarMembro(outra);
  const saiuSemConsulta = await criarMembro(null);
  const { id: pacienteId } = await criarPaciente(unidade);
  const marcar = (profissional: Membro, inicio: string, cancelada = false) =>
    inserirConsulta({ profissional, pacienteId, unidade, inicio, cancelada });
  await marcar(bloqueadoComConsulta, `${diaDaqui(5)}T08:00`);
  await marcar(saiuComConsulta, `${diaDaqui(5)}T09:00`);
  await marcar(bloqueadoSemConsulta, `${diaDaqui(-5)}T08:00`);
  await marcar(saiuSemConsulta, `${diaDaqui(5)}T10:00`, true);
  await pool.query("update usuario set nome = 'Aaa Primeira' where id = $1", [
    saiuComConsulta.usuarioId,
  ]);

  const lista = await listarProfissionaisDaUnidade(ana.autorizacao, deps());
  assert.deepEqual(
    new Map(lista.map((item) => [item.id, item.agendavel])),
    new Map([
      [saiuComConsulta.id, false],
      ...[
        { id: ana.id, agendavel: true },
        { id: pendente.id, agendavel: true },
        { id: bloqueadoComConsulta.id, agendavel: false },
      ]
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .map((item) => [item.id, item.agendavel] as [string, boolean]),
    ]),
  );
  const cbo = await pool.query("select descricao from cbo where codigo = '225130'");
  assert.deepEqual(lista[0], {
    id: saiuComConsulta.id,
    nome: "Aaa Primeira",
    papel: "medicina",
    cbo: "225130",
    especialidade: cbo.rows[0].descricao,
    agendavel: false,
  });

  await obterExpediente(ana.autorizacao, saiuComConsulta.id, deps());
  const recusa = "Este profissional não atende mais nesta unidade.";
  const dia = diaDaqui(20);
  for (const { id } of [saiuComConsulta, bloqueadoComConsulta]) {
    await esperarErro(gravarExpediente(ana, id, []), 409, recusa);
    await esperarErro(
      bloquear(ana, id, { inicio: `${dia}T08:00`, fim: `${dia}T09:00` }),
      409,
      recusa,
    );
  }
});

test("a busca acha por trecho do nome e pelo começo do CPF, só na própria unidade", async () => {
  const { unidade, ana } = await criarEquipe();
  const outra = await criarUnidadeDeTeste(`UBS ${randomUUID()}`);
  const conceicao = await criarPaciente(unidade, { nome: "Maria da Conceição Fictícia" });
  const cem = await criarPaciente(unidade, { nome: "Cem 100%_\\ Fictício" });
  const alheios = [
    await criarPaciente(outra, { nome: "Maria da Conceição Alheia" }),
    await criarPaciente(null, { nome: `${PREFIXO}Conceição Solta` }),
    await criarPaciente(unidade, { nome: "Conceição Inativa", situacao: "inativo" }),
  ];

  for (const q of ["conceicao", "  CONCEIÇÃO ", "Conceic\u0327a\u0303o"]) {
    assert.deepEqual(await buscar(ana, q), [conceicao], q);
  }
  const { cpf } = conceicao;
  const comPonto = `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
  for (const q of [cpf, comPonto, comPonto.slice(0, 13)]) {
    assert.deepEqual(await buscar(ana, q), [conceicao], q);
  }
  assert.deepEqual(await buscar(ana, cpf.slice(4, 10)), []);
  for (const alheio of alheios) assert.deepEqual(await buscar(ana, alheio.cpf), []);

  assert.deepEqual(await buscar(ana, "100%_\\"), [cem]);
  assert.deepEqual(await buscar(ana, "%%%"), []);
  assert.deepEqual(await buscar(ana, "___"), []);
});

test("a busca recusa termo fora do limite e devolve no máximo 20, por nome", async () => {
  const { unidade, ana } = await criarEquipe();
  for (const [corpo, mensagem] of [
    [undefined, "Busca inválida."],
    [{ q: 123 }, "Busca inválida."],
    [{ q: ["abc"] }, "Busca inválida."],
    [{ q: " ab " }, "Digite ao menos 3 caracteres."],
    [{ q: "12" }, "Digite ao menos 3 caracteres."],
    [{ q: "a".repeat(201) }, "Busca aceita no máximo 200 caracteres."],
  ] as const) {
    await esperarErro(buscarPacientes(ana.autorizacao, corpo, deps()), 400, mensagem);
  }
  assert.deepEqual(await auditoriasDe(ana, "paciente_busca"), []);

  for (let numero = 21; numero >= 1; numero -= 1) {
    await criarPaciente(unidade, { nome: `Limite ${String(numero).padStart(2, "0")}` });
  }
  const achados = await buscar(ana, "limite");
  assert.deepEqual(
    achados.map(({ nome }) => nome),
    Array.from({ length: 20 }, (_, posicao) => `Limite ${String(posicao + 1).padStart(2, "0")}`),
  );
});

test("cada busca aceita deixa rastro sem o termo, e sem rastro não há resposta", async () => {
  const { unidade, ana } = await criarEquipe();
  await criarPaciente(unidade, { nome: "Rastro Fictício" });
  await buscar(ana, "rastro");
  await buscar(ana, "ninguém");
  const rastro = { ficha_id: unidade, acao: "buscar", campo: "resultados", anterior: null };
  const gravadas = await auditoriasDe(ana, "paciente_busca");
  assert.deepEqual(gravadas, [
    { ...rastro, novo: "1" },
    { ...rastro, novo: "0" },
  ]);

  const semRastro = {
    async connect() {
      throw new Error("não usado");
    },
    async query(sql: string, valores?: unknown[]) {
      if (sql.includes("insert into auditoria")) throw new Error("auditoria fora");
      return pool.query(sql, valores);
    },
  } as unknown as Pool;
  await assert.rejects(buscar(ana, "rastro", semRastro), /auditoria fora/);
  const { id } = await criarPaciente(unidade);
  await assert.rejects(
    listarConsultasDoPaciente(ana.autorizacao, id, deps(semRastro)),
    /auditoria fora/,
  );
});

test("as próximas consultas trazem só as futuras marcadas na unidade, com rastro", async () => {
  const { unidade, ana } = await criarEquipe();
  const outra = await criarUnidadeDeTeste(`UBS ${randomUUID()}`);
  const paciente = await criarPaciente(unidade);
  const marcar = (inicio: string, campos: { unidade?: string; cancelada?: boolean } = {}) =>
    inserirConsulta({ profissional: ana, pacienteId: paciente.id, unidade, inicio, ...campos });
  const depois = await marcar(`${diaDaqui(9)}T23:30`);
  const antes = await marcar(`${diaDaqui(3)}T09:00`);
  await marcar(`${diaDaqui(-3)}T09:00`);
  await marcar(`${diaDaqui(4)}T09:00`, { cancelada: true });
  await marcar(`${diaDaqui(5)}T09:00`, { unidade: outra });

  const cbo = await pool.query("select descricao from cbo where codigo = '225130'");
  const comum = {
    paciente: { id: paciente.id, nome: paciente.nome },
    profissional: {
      id: ana.id,
      nome: "Ana Agenda",
      cbo: "225130",
      especialidade: cbo.rows[0].descricao,
    },
  };
  assert.deepEqual(await listarConsultasDoPaciente(ana.autorizacao, paciente.id, deps()), [
    { id: antes, inicio: `${diaDaqui(3)}T09:00`, fim: `${diaDaqui(3)}T09:30`, ...comum },
    { id: depois, inicio: `${diaDaqui(9)}T23:30`, fim: `${diaDaqui(10)}T00:00`, ...comum },
  ]);
  assert.deepEqual(await auditoriasDe(ana, "paciente"), [
    { ficha_id: paciente.id, acao: "ler", campo: "agendamentos", anterior: null, novo: null },
  ]);

  await pool.query("update paciente set situacao = 'inativo' where id = $1", [paciente.id]);
  await esperarErro(listarConsultasDoPaciente(ana.autorizacao, paciente.id, deps()), 404);
});

function fichaPaciente() {
  sequencia += 1;
  return {
    nome: "Rita Fictícia",
    cpf: cpfDeTeste(sequencia),
    nascimento: "1990-01-15",
    telefone: "(51) 99999-9999",
  };
}

test("o cadastro rápido grava na unidade de quem cadastra, sem usuário nem e-mail", async () => {
  const { unidade, ana } = await criarEquipe();
  const corpo = fichaPaciente();
  const criado = await cadastrar(ana, { ...corpo, unidadeId: randomUUID() });
  assert.deepEqual(criado, { id: criado.id, nome: corpo.nome, cpf: corpo.cpf });
  const linhas = await pool.query(
    `select nome, cpf, to_char(nascimento, 'YYYY-MM-DD') as nascimento, telefone, origem,
            situacao, unidade_id, usuario_id, email, logradouro, municipio
     from paciente where id = $1`,
    [criado.id],
  );
  assert.deepEqual(linhas.rows[0], {
    ...corpo,
    telefone: "51999999999",
    origem: "equipe",
    situacao: "ativo",
    unidade_id: unidade,
    usuario_id: null,
    email: null,
    logradouro: null,
    municipio: null,
  });
  await cadastrar(ana, fichaPaciente());
  const auditorias = await auditoriasDe(ana, "paciente");
  assert.equal(auditorias.length, 2);
  assert.deepEqual(auditorias[0], {
    ficha_id: criado.id,
    acao: "criar",
    campo: null,
    anterior: null,
    novo: null,
  });

  await esperarErro(cadastrar(ana, { ...corpo, cpf: "12345678900" }), 400, "CPF inválido.");
  const semRastro = fichaPaciente();
  await assert.rejects(cadastrar(ana, semRastro, poolSemAuditoria()), /auditoria fora/);
  assert.deepEqual(await buscar(ana, semRastro.cpf), []);
});

test("CPF repetido dá 409 com a mensagem certa, auditado sem o CPF", async () => {
  const { unidade, ana } = await criarEquipe();
  const outra = await criarUnidadeDeTeste(`UBS ${randomUUID()}`);
  const fora = "CPF já cadastrado. Peça à gestão para conferir a ficha e a unidade.";
  const casos = [
    [await criarPaciente(unidade), "CPF já cadastrado na sua unidade.", "na_unidade"],
    [await criarPaciente(outra), fora, "fora"],
    [await criarPaciente(null), fora, "fora"],
    [await criarPaciente(unidade, { situacao: "inativo" }), fora, "fora"],
  ] as const;
  for (const [{ cpf }, mensagem] of casos) {
    await esperarErro(cadastrar(ana, { ...fichaPaciente(), cpf }), 409, mensagem);
    const linhas = await pool.query("select id from paciente where cpf = $1", [cpf]);
    assert.equal(linhas.rowCount, 1);
  }
  assert.deepEqual(
    await auditoriasDe(ana, "paciente"),
    casos.map(([, , novo]) => ({
      ficha_id: unidade,
      acao: "cadastro_recusado",
      campo: "cpf",
      anterior: null,
      novo,
    })),
  );
});

test("dois cadastros simultâneos do mesmo CPF: um grava e o outro recebe 409", async () => {
  const { ana } = await criarEquipe();
  const corpo = fichaPaciente();
  const fins = await Promise.allSettled([cadastrar(ana, corpo), cadastrar(ana, corpo)]);
  assert.deepEqual(fins.map(({ status }) => status).sort(), ["fulfilled", "rejected"]);
  const recusado = fins.find((fim) => fim.status === "rejected");
  await esperarErro(Promise.reject(recusado?.reason), 409, "CPF já cadastrado na sua unidade.");
});

test("o expediente é gravado, relido, trocado e apagado, com cada troca auditada", async () => {
  const { unidade, ana } = await criarEquipe();
  const bia = await criarMembro(unidade);
  const tarde = { diaSemana: 1, inicio: "13:00", fim: "17:00" };
  const manha = { diaSemana: 1, inicio: "08:00", fim: "12:00" };
  const domingo = { diaSemana: 0, inicio: "00:00", fim: "23:30" };

  const semana = { intervalos: [domingo, manha, tarde], bloqueios: [] };
  assert.deepEqual(await gravarExpediente(ana, bia.id, [tarde, domingo, manha]), semana);
  assert.deepEqual(await obterExpediente(ana.autorizacao, bia.id, deps()), semana);
  assert.deepEqual((await obterExpediente(ana.autorizacao, ana.id, deps())).intervalos, []);

  await esperarErro(
    gravarExpediente(ana, bia.id, [manha, { ...tarde, inicio: "11:30" }]),
    400,
    "Há intervalos sobrepostos no mesmo dia.",
  );
  await assert.rejects(gravarExpediente(ana, bia.id, [], poolSemAuditoria()), /auditoria fora/);
  assert.deepEqual(await obterExpediente(ana.autorizacao, bia.id, deps()), semana);

  assert.deepEqual((await gravarExpediente(ana, bia.id, [tarde])).intervalos, [tarde]);
  assert.deepEqual((await gravarExpediente(ana, bia.id.toUpperCase(), [])).intervalos, []);

  const auditorias = await auditoriasDe(ana, "expediente");
  assert.deepEqual(
    auditorias.map(({ anterior, novo, ...resto }) => ({
      ...resto,
      anterior: JSON.parse(anterior),
      novo: JSON.parse(novo),
    })),
    [
      [[], semana.intervalos],
      [semana.intervalos, [tarde]],
      [[tarde], []],
    ].map(([anterior, novo]) => ({
      ficha_id: bia.id,
      acao: "editar",
      campo: "intervalos",
      anterior,
      novo,
    })),
  );
});

const OUTRA_UNIDADE =
  "Há consulta marcada em outra unidade nesse período. Peça à unidade anterior para cancelar.";

test("expediente que deixa consulta futura de fora responde 409 sem gravar", async () => {
  const { unidade, ana } = await criarEquipe();
  const outra = await criarUnidadeDeTeste(`UBS ${randomUUID()}`);
  const { id: pacienteId } = await criarPaciente(unidade);
  const dia = diaDaqui(7);
  const manha = { diaSemana: diaDaSemana(dia), inicio: "08:00", fim: "12:00" };
  await gravarExpediente(ana, ana.id, [manha]);
  const consulta = { profissional: ana, pacienteId, unidade };
  await inserirConsulta({ ...consulta, inicio: `${dia}T11:30` });
  await inserirConsulta({ ...consulta, inicio: `${diaDaqui(-7)}T20:00` });
  await inserirConsulta({ ...consulta, inicio: `${dia}T20:00`, cancelada: true });

  const recusa = "Há consulta marcada fora desse expediente. Cancele ou reagende antes.";
  for (const intervalos of [[], [{ ...manha, fim: "11:30" }], [{ ...manha, inicio: "12:00", fim: "13:00" }]]) {
    await esperarErro(gravarExpediente(ana, ana.id, intervalos), 409, recusa);
  }
  assert.deepEqual((await obterExpediente(ana.autorizacao, ana.id, deps())).intervalos, [manha]);
  const justo = { ...manha, inicio: "11:30" };
  assert.deepEqual((await gravarExpediente(ana, ana.id, [justo])).intervalos, [justo]);

  await inserirConsulta({ ...consulta, unidade: outra, inicio: `${dia}T15:00` });
  await esperarErro(gravarExpediente(ana, ana.id, [manha]), 409, OUTRA_UNIDADE);
  await esperarErro(gravarExpediente(ana, ana.id, []), 409, recusa);
  assert.equal((await auditoriasDe(ana, "expediente")).length, 2);
});

test("o bloqueio é gravado, listado enquanto não termina e removido, com auditoria", async () => {
  const { ana } = await criarEquipe();
  const corpo = { inicio: `${diaDaqui(-2)}T08:00`, fim: `${diaDaqui(5)}T12:30`, motivo: " Curso " };
  const criado = await bloquear(ana, ana.id, corpo);
  const esperado = { ...corpo, id: criado.id, motivo: "Curso" };
  assert.deepEqual(criado, esperado);
  await pool.query(
    `insert into agenda_bloqueio (id, profissional_id, inicio, fim, criado_por)
     values ($1, $2, $3, $4, $5)`,
    [randomUUID(), ana.id, `${diaDaqui(-9)}T08:00`, `${diaDaqui(-8)}T08:00`, ana.usuarioId],
  );
  assert.deepEqual((await obterExpediente(ana.autorizacao, ana.id, deps())).bloqueios, [esperado]);

  await esperarErro(
    bloquear(ana, ana.id, { inicio: `${diaDaqui(-3)}T08:00`, fim: `${diaDaqui(-2)}T08:00` }),
    400,
    "O bloqueio tem que terminar no futuro.",
  );
  await assert.rejects(bloquear(ana, ana.id, corpo, poolSemAuditoria()), /auditoria fora/);
  const id = String(criado.id);
  await assert.rejects(
    removerBloqueio(ana.autorizacao, id, deps(poolSemAuditoria())),
    /auditoria fora/,
  );
  assert.deepEqual((await obterExpediente(ana.autorizacao, ana.id, deps())).bloqueios, [esperado]);

  assert.deepEqual(await removerBloqueio(ana.autorizacao, id, deps()), { ok: true });
  assert.deepEqual((await obterExpediente(ana.autorizacao, ana.id, deps())).bloqueios, []);
  await esperarErro(removerBloqueio(ana.autorizacao, id, deps()), 404, NAO_ENCONTRADO.bloqueio);
  assert.deepEqual(await auditoriasDe(ana, "bloqueio"), [
    { ficha_id: id, acao: "criar", campo: null, anterior: null, novo: null },
    { ficha_id: id, acao: "excluir", campo: null, anterior: `${corpo.inicio}/${corpo.fim}`, novo: null },
  ]);
});

test("bloqueio que cruza consulta futura responde 409 sem gravar", async () => {
  const { unidade, ana } = await criarEquipe();
  const outra = await criarUnidadeDeTeste(`UBS ${randomUUID()}`);
  const { id: pacienteId } = await criarPaciente(unidade);
  const dia = diaDaqui(7);
  const consulta = { profissional: ana, pacienteId, unidade };
  await inserirConsulta({ ...consulta, inicio: `${dia}T09:00` });
  await inserirConsulta({ ...consulta, inicio: `${dia}T11:00`, cancelada: true });
  await inserirConsulta({ ...consulta, unidade: outra, inicio: `${dia}T15:00` });

  const recusa = "Há consulta marcada nesse período. Cancele ou reagende antes.";
  const tentar = (inicio: string, fim: string) =>
    bloquear(ana, ana.id, { inicio: `${dia}T${inicio}`, fim: `${dia}T${fim}` });
  await esperarErro(tentar("08:00", "09:30"), 409, recusa);
  await esperarErro(tentar("08:00", "18:00"), 409, recusa);
  await esperarErro(tentar("14:00", "16:00"), 409, OUTRA_UNIDADE);
  assert.deepEqual((await obterExpediente(ana.autorizacao, ana.id, deps())).bloqueios, []);
  await tentar("08:00", "09:00");
  await tentar("09:30", "15:00");
});

test("expediente e bloqueio esperam a trava e enxergam a consulta marcada antes deles", async () => {
  const { unidade, ana } = await criarEquipe();
  const { id: pacienteId } = await criarPaciente(unidade);
  const dia = diaDaqui(7);
  const outraGravacao = await pool.connect();
  try {
    await outraGravacao.query("begin");
    await travarAgenda(outraGravacao, ana.id);
    const gravacoes = Promise.allSettled([
      bloquear(ana, ana.id.toUpperCase(), { inicio: `${dia}T08:00`, fim: `${dia}T12:00` }),
      gravarExpediente(ana, ana.id, []),
    ]);
    const limite = Date.now() + 5_000;
    for (;;) {
      const espera = await outraGravacao.query(
        `select count(*)::int as n from pg_locks
         where locktype = 'advisory' and classid = 73 and not granted
           and database = (select oid from pg_database where datname = current_database())`,
      );
      if (espera.rows[0].n === 2) break;
      assert.ok(Date.now() < limite, "as duas gravações deveriam esperar a trava");
    }
    await inserirConsulta({ profissional: ana, pacienteId, unidade, inicio: `${dia}T09:00` });
    await outraGravacao.query("commit");
    for (const fim of await gravacoes) {
      assert.equal(fim.status, "rejected");
      await esperarErro(Promise.reject(fim.reason), 409);
    }
  } finally {
    await outraGravacao.query("rollback");
    outraGravacao.release();
  }
});

const TODO_DIA = [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({
  diaSemana,
  inicio: "08:00",
  fim: "10:00",
}));
const OCUPADO = "Horário já ocupado. Escolha outro.";
const PACIENTE_OCUPADO = "O paciente já tem consulta neste horário.";
const AGENDA_MUDOU = "A agenda mudou. Atualize e tente de novo.";
const NAO_ATENDE = "Este profissional não atende mais nesta unidade.";

async function criarEquipeComExpediente() {
  const equipe = await criarEquipe();
  await gravarExpediente(equipe.ana, equipe.ana.id, TODO_DIA);
  return { ...equipe, paciente: await criarPaciente(equipe.unidade) };
}

function lerAgenda(autor: Membro, id: string, de: unknown, ate: unknown, banco?: Pool) {
  return obterAgenda({ autorizacao: autor.autorizacao, id, de, ate }, deps(banco));
}

async function livresDe(autor: Membro, id: string, dia: number) {
  const agenda = await lerAgenda(autor, id, diaDaqui(dia), diaDaqui(dia + 1));
  return agenda.livres.map((inicio) => inicio.slice(11));
}

function marcar(
  autor: Membro,
  profissionalId: string,
  pacienteId: string,
  inicio: string,
  banco?: Pool,
) {
  return marcarConsulta(
    { autorizacao: autor.autorizacao, corpo: { profissionalId, pacienteId, inicio } },
    deps(banco),
    corpoAgendamento,
  );
}

function cancelar(autor: Membro, id: string, corpo: unknown = { motivo: "Desistiu" }, banco?: Pool) {
  return cancelarConsulta(
    { autorizacao: autor.autorizacao, id, corpo },
    deps(banco),
    corpoCancelamento,
  );
}

function reagendar(autor: Membro, id: string, inicio: string, banco?: Pool) {
  return reagendarConsulta(
    { autorizacao: autor.autorizacao, id, corpo: { inicio } },
    deps(banco),
    corpoReagendamento,
  );
}

async function consultasDe(profissionalId: string) {
  const linhas = await pool.query(
    `select id, paciente_id, unidade_id, to_char(inicio, 'YYYY-MM-DD"T"HH24:MI') as inicio,
            situacao, reagendado_de, motivo_cancelamento as motivo, cancelado_por,
            cancelado_em is not null as com_data, criado_por
     from agendamento where profissional_id = $1 order by criado_em, agendamento.inicio`,
    [profissionalId],
  );
  return linhas.rows;
}

async function marcadasDe(profissionalId: string): Promise<string[]> {
  return (await consultasDe(profissionalId))
    .filter(({ situacao }) => situacao === "agendado")
    .map(({ id }) => id)
    .sort();
}

function recusadas(fins: PromiseSettledResult<unknown>[]): ErroHttp[] {
  return fins.flatMap((fim) => {
    if (fim.status === "fulfilled") return [];
    assert.ok(fim.reason instanceof ErroHttp, String(fim.reason));
    assert.equal(fim.reason.status, 409, fim.reason.message);
    return [fim.reason];
  });
}

test("a agenda traz o período com consultas, bloqueios e livres, e deixa rastro", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const outra = await criarUnidadeDeTeste(`UBS ${randomUUID()}`);
  const dia = diaDaqui(7);
  const seguinte = diaDaqui(8);
  const consulta = { profissional: ana, pacienteId: paciente.id, unidade };
  const id = await inserirConsulta({ ...consulta, inicio: `${dia}T08:00` });
  await inserirConsulta({ ...consulta, inicio: `${dia}T09:30`, cancelada: true });
  await inserirConsulta({ ...consulta, inicio: `${seguinte}T08:00` });
  await inserirConsulta({ ...consulta, unidade: outra, inicio: `${dia}T08:30` });
  const bloqueio = await bloquear(ana, ana.id, { inicio: `${dia}T09:00`, fim: `${dia}T09:30` });
  await bloquear(ana, ana.id, { inicio: `${seguinte}T00:00`, fim: `${seguinte}T01:00` });

  const { agora, ...agenda } = await lerAgenda(ana, ana.id.toUpperCase(), dia, seguinte);
  assert.match(agora, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  const cbo = await pool.query("select descricao from cbo where codigo = '225130'");
  const especialidade = cbo.rows[0].descricao;
  const ficha = { id: ana.id, nome: "Ana Agenda", cbo: "225130", especialidade };
  assert.deepEqual(agenda, {
    profissional: { ...ficha, papel: "medicina", agendavel: true },
    intervalos: TODO_DIA,
    bloqueios: [
      {
        id: null,
        inicio: `${dia}T08:30`,
        fim: `${dia}T09:00`,
        motivo: "Consulta em outra unidade",
      },
      bloqueio,
    ],
    agendamentos: [
      {
        id,
        inicio: `${dia}T08:00`,
        fim: `${dia}T08:30`,
        paciente: { id: paciente.id, nome: paciente.nome },
        profissional: ficha,
      },
    ],
    livres: [`${dia}T09:30`],
  });
  assert.equal(JSON.stringify(agenda).includes(paciente.cpf), false);
  assert.deepEqual(await auditoriasDe(ana, "agenda"), [
    { ficha_id: ana.id, acao: "ler", campo: "periodo", anterior: null, novo: `${dia}/${seguinte}` },
  ]);

  const semRastro = {
    async query(sql: string, valores?: unknown[]) {
      if (sql.includes("insert into auditoria")) throw new Error("auditoria fora");
      return pool.query(sql, valores);
    },
  } as unknown as Pool;
  await assert.rejects(lerAgenda(ana, ana.id, dia, seguinte, semRastro), /auditoria fora/);
});

test("a agenda aceita até 31 dias e recusa período que não é data ou não anda", async () => {
  const { ana } = await criarEquipe();
  for (const [de, ate] of [
    ["2027-01-01", "2027-02-02"],
    ["2027-01-01", "2027-01-01"],
    ["2027-01-02", "2027-01-01"],
    ["2027-02-30", "2027-03-05"],
    ["2027-13-01", "2027-13-05"],
    ["0000-01-01", "0000-01-05"],
    ["2027-01-01T00:00", "2027-01-05"],
    [undefined, "2027-01-05"],
    ["2027-01-01", undefined],
    [["2027-01-01"], "2027-01-05"],
  ]) {
    await esperarErro(lerAgenda(ana, ana.id, de, ate), 400, "Período inválido.");
  }
  assert.deepEqual(await auditoriasDe(ana, "agenda"), []);
  assert.deepEqual((await lerAgenda(ana, ana.id, "2027-01-01", "2027-02-01")).livres, []);
});

test("marcar grava a consulta, ocupa o horário e audita", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const inicio = `${diaDaqui(7)}T08:30`;
  const criada = await marcar(ana, ana.id.toUpperCase(), paciente.id, inicio);
  const agenda = await lerAgenda(ana, ana.id, diaDaqui(7), diaDaqui(8));
  assert.deepEqual(agenda.agendamentos, [criada]);
  assert.equal(criada.inicio, inicio);
  assert.deepEqual(await livresDe(ana, ana.id, 7), ["08:00", "09:00", "09:30"]);
  assert.deepEqual(await consultasDe(ana.id), [
    {
      id: criada.id,
      paciente_id: paciente.id,
      unidade_id: unidade,
      inicio,
      situacao: "agendado",
      reagendado_de: null,
      motivo: null,
      cancelado_por: null,
      com_data: false,
      criado_por: ana.usuarioId,
    },
  ]);

  // repetir devolve a mesma, mesmo que o horário já não sirva para uma nova
  await pool.query("delete from agenda_expediente where profissional_id = $1", [ana.id]);
  assert.deepEqual(await marcar(ana, ana.id, paciente.id, inicio), criada);
  assert.equal((await consultasDe(ana.id)).length, 1);
  assert.deepEqual(await auditoriasDe(ana, "agendamento"), [
    { ficha_id: criada.id, acao: "criar", campo: "inicio", anterior: null, novo: inicio },
  ]);
});

test("marcar recusa horário que não serve, sem gravar", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const bia = await criarMembro(unidade);
  await gravarExpediente(ana, bia.id, TODO_DIA);
  const outroPaciente = await criarPaciente(unidade);
  const dia = diaDaqui(7);
  await bloquear(ana, ana.id, { inicio: `${dia}T09:00`, fim: `${dia}T09:30` });
  const { id } = await marcar(ana, ana.id, paciente.id, `${dia}T08:00`);

  const casos: [string, string, string, number, string][] = [
    [ana.id, paciente.id, `${diaDaqui(-2)}T08:00`, 400, "Escolha um horário futuro."],
    [ana.id, paciente.id, `${dia}T10:00`, 409, "Fora do expediente do profissional."],
    [ana.id, paciente.id, `${dia}T09:00`, 409, "Horário bloqueado."],
    [ana.id, outroPaciente.id, `${dia}T08:00`, 409, OCUPADO],
    [bia.id, paciente.id, `${dia}T08:00`, 409, PACIENTE_OCUPADO],
    [ana.id, paciente.id, `${dia}T08:15`, 400, "Agendamento inválido."],
  ];
  for (const [profissionalId, pacienteId, inicio, status, mensagem] of casos) {
    await esperarErro(marcar(ana, profissionalId, pacienteId, inicio), status, mensagem);
  }
  await assert.rejects(
    marcar(ana, ana.id, paciente.id, `${dia}T08:30`, poolSemAuditoria()),
    /auditoria fora/,
  );
  assert.deepEqual(await marcadasDe(ana.id), [id]);
  assert.deepEqual(await marcadasDe(bia.id), []);
});

test("marcar só aceita profissional agendável e paciente ativo da própria unidade", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const outra = await criarEquipeComExpediente();
  const bloqueado = await criarMembro(unidade, "bloqueado");
  const inicio = `${diaDaqui(7)}T08:00`;
  // ainda visível, por causa da consulta futura
  await inserirConsulta({ profissional: bloqueado, pacienteId: paciente.id, unidade, inicio });

  for (const id of [outra.ana.id, bloqueado.id, randomUUID()]) {
    await esperarErro(marcar(ana, id, paciente.id, inicio), 404, NAO_ENCONTRADO.profissional);
  }
  const inativo = await criarPaciente(unidade, { situacao: "inativo" });
  const solto = await criarPaciente(null);
  for (const id of [outra.paciente.id, inativo.id, solto.id, randomUUID()]) {
    await esperarErro(marcar(ana, ana.id, id, inicio), 404, NAO_ENCONTRADO.paciente);
  }
  assert.deepEqual(await marcadasDe(ana.id), []);
});

test("duas marcações simultâneas do mesmo horário: uma grava e a outra recebe 409", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const outroPaciente = await criarPaciente(unidade);
  const inicio = `${diaDaqui(7)}T08:00`;
  const fins = await Promise.allSettled([
    marcar(ana, ana.id, paciente.id, inicio),
    marcar(ana, ana.id, outroPaciente.id, inicio),
  ]);
  assert.deepEqual(recusadas(fins).map(({ message }) => message), [OCUPADO]);
  assert.equal((await marcadasDe(ana.id)).length, 1);

  const repetidas = await Promise.all([
    marcar(ana, ana.id, paciente.id, `${diaDaqui(8)}T08:00`),
    marcar(ana, ana.id, paciente.id, `${diaDaqui(8)}T08:00`),
  ]);
  assert.deepEqual(repetidas[0], repetidas[1]);
  assert.equal((await marcadasDe(ana.id)).length, 2);
});

test("o mesmo paciente com dois profissionais no mesmo horário: só um grava", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const bia = await criarMembro(unidade);
  await gravarExpediente(ana, bia.id, TODO_DIA);
  const inicio = `${diaDaqui(7)}T08:00`;
  const fins = await Promise.allSettled([
    marcar(ana, ana.id, paciente.id, inicio),
    marcar(ana, bia.id, paciente.id, inicio),
  ]);
  assert.deepEqual(recusadas(fins).map(({ message }) => message), [PACIENTE_OCUPADO]);
});

test("marcação e bloqueio simultâneos do mesmo horário: só um grava", async () => {
  const { ana, paciente } = await criarEquipeComExpediente();
  for (let dia = 7; dia < 17; dia += 1) {
    const data = diaDaqui(dia);
    const acoes = [
      () => marcar(ana, ana.id, paciente.id, `${data}T08:00`),
      () => bloquear(ana, ana.id, { inicio: `${data}T08:00`, fim: `${data}T09:00` }),
    ];
    // alterna quem sai na frente
    if (dia % 2) acoes.reverse();
    const fins = await Promise.allSettled<unknown>(acoes.map((acao) => acao()));
    assert.equal(recusadas(fins).length, 1);
    const agenda = await lerAgenda(ana, ana.id, data, diaDaqui(dia + 1));
    assert.equal(agenda.agendamentos.length + agenda.bloqueios.length, 1);
  }
});

test("cancelar exige motivo, libera o horário e grava motivo, autor e data", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const bia = await criarMembro(unidade);
  const inicio = `${diaDaqui(7)}T08:00`;
  const { id } = await marcar(ana, ana.id, paciente.id, inicio);

  for (const corpo of [undefined, {}, { motivo: "  ab " }]) {
    await esperarErro(cancelar(bia, id, corpo ?? null), 400, "Informe o motivo do cancelamento.");
  }
  await assert.rejects(cancelar(bia, id, undefined, poolSemAuditoria()), /auditoria fora/);
  assert.deepEqual(await marcadasDe(ana.id), [id]);

  assert.deepEqual(await cancelar(bia, id, { motivo: " Paciente viajou " }), { ok: true });
  assert.deepEqual(await livresDe(ana, ana.id, 7), ["08:00", "08:30", "09:00", "09:30"]);
  assert.deepEqual(await listarConsultasDoPaciente(ana.autorizacao, paciente.id, deps()), []);
  const [linha] = await consultasDe(ana.id);
  assert.equal(linha.situacao, "cancelado");
  assert.equal(linha.motivo, "Paciente viajou");
  assert.equal(linha.cancelado_por, bia.usuarioId);
  assert.equal(linha.com_data, true);
  assert.deepEqual(await auditoriasDe(bia, "agendamento"), [
    { ficha_id: id, acao: "cancelar", campo: "situacao", anterior: "agendado", novo: "cancelado" },
  ]);

  await esperarErro(cancelar(bia, id), 409, "Esta consulta já foi cancelada.");
  await esperarErro(reagendar(bia, id, `${diaDaqui(7)}T09:00`), 409, "Esta consulta já foi cancelada.");
  await marcar(ana, ana.id, paciente.id, inicio);
});

test("consulta passada não é cancelada nem reagendada", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const id = await inserirConsulta({
    profissional: ana,
    pacienteId: paciente.id,
    unidade,
    inicio: `${diaDaqui(-2)}T08:00`,
  });
  const recusa = "Esta consulta já começou ou já passou.";
  await esperarErro(cancelar(ana, id), 409, recusa);
  await esperarErro(reagendar(ana, id, `${diaDaqui(7)}T08:00`), 409, recusa);
  assert.deepEqual(await marcadasDe(ana.id), [id]);
});

test("profissional bloqueado depois de marcar deixa cancelar, mas não reagendar", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const bia = await criarMembro(unidade);
  await gravarExpediente(ana, bia.id, TODO_DIA);
  const { id } = await marcar(ana, bia.id, paciente.id, `${diaDaqui(7)}T08:00`);
  await pool.query("update usuario set situacao = 'bloqueado' where id = $1", [bia.usuarioId]);

  const agenda = await lerAgenda(ana, bia.id, diaDaqui(7), diaDaqui(8));
  assert.equal(agenda.profissional.agendavel, false);
  assert.deepEqual(agenda.agendamentos.map((consulta) => consulta.id), [id]);
  assert.deepEqual(agenda.livres, []);
  await esperarErro(reagendar(ana, id, `${diaDaqui(7)}T09:00`), 409, NAO_ATENDE);
  assert.deepEqual(await marcadasDe(bia.id), [id]);
  assert.deepEqual(await cancelar(ana, id), { ok: true });
});

test("reagendar cancela a antiga e cria a nova, e repetir devolve a mesma", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const de = `${diaDaqui(7)}T08:00`;
  const para = `${diaDaqui(8)}T09:30`;
  const antiga = await marcar(ana, ana.id, paciente.id, de);
  const nova = await reagendar(ana, antiga.id, para);
  assert.deepEqual(nova, {
    ...antiga,
    id: nova.id,
    inicio: para,
    fim: `${diaDaqui(8)}T10:00`,
  });
  assert.notEqual(nova.id, antiga.id);
  assert.deepEqual(await reagendar(ana, antiga.id, para), nova);
  await esperarErro(
    reagendar(ana, antiga.id, `${diaDaqui(8)}T09:00`),
    409,
    "Esta consulta já foi cancelada.",
  );

  const comum = { paciente_id: paciente.id, unidade_id: unidade, criado_por: ana.usuarioId };
  assert.deepEqual(await consultasDe(ana.id), [
    {
      ...comum,
      id: antiga.id,
      inicio: de,
      situacao: "cancelado",
      reagendado_de: null,
      motivo: "Reagendado.",
      cancelado_por: ana.usuarioId,
      com_data: true,
    },
    {
      ...comum,
      id: nova.id,
      inicio: para,
      situacao: "agendado",
      reagendado_de: antiga.id,
      motivo: null,
      cancelado_por: null,
      com_data: false,
    },
  ]);
  const auditorias = await auditoriasDe(ana, "agendamento");
  assert.equal(auditorias.length, 3);
  const esperadas = [
    { ficha_id: antiga.id, acao: "criar", campo: "inicio", anterior: null, novo: de },
    { ficha_id: antiga.id, acao: "reagendar", campo: "inicio", anterior: de, novo: para },
    { ficha_id: nova.id, acao: "criar", campo: "inicio", anterior: null, novo: para },
  ];
  for (const esperada of esperadas) {
    // as duas do reagendamento têm o mesmo now(), então a ordem entre elas não é fixa
    assert.ok(auditorias.some((linha) => isDeepStrictEqual(linha, esperada)), esperada.acao);
  }
  assert.deepEqual(await livresDe(ana, ana.id, 7), ["08:00", "08:30", "09:00", "09:30"]);
});

test("reagendar recusado mantém a consulta antiga marcada", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const bia = await criarMembro(unidade);
  await gravarExpediente(ana, bia.id, TODO_DIA);
  const outroPaciente = await criarPaciente(unidade);
  const dia = diaDaqui(7);
  const { id } = await marcar(ana, ana.id, paciente.id, `${dia}T08:00`);
  const ocupada = await marcar(ana, ana.id, outroPaciente.id, `${dia}T08:30`);
  await marcar(ana, bia.id, paciente.id, `${dia}T09:30`);
  await bloquear(ana, ana.id, { inicio: `${dia}T09:00`, fim: `${dia}T09:30` });

  const casos: [string, number, string][] = [
    [`${dia}T08:00`, 400, "Escolha um horário diferente do atual."],
    [`${dia}T08:30`, 409, OCUPADO],
    [`${dia}T09:00`, 409, "Horário bloqueado."],
    [`${dia}T09:30`, 409, PACIENTE_OCUPADO],
    [`${dia}T10:00`, 409, "Fora do expediente do profissional."],
    [`${diaDaqui(-2)}T08:00`, 400, "Escolha um horário futuro."],
    ["amanhã", 400, "Escolha um horário válido."],
  ];
  for (const [inicio, status, mensagem] of casos) {
    await esperarErro(reagendar(ana, id, inicio), status, mensagem);
  }
  await assert.rejects(
    reagendar(ana, id, `${diaDaqui(8)}T08:00`, poolSemAuditoria()),
    /auditoria fora/,
  );
  await pool.query("update paciente set situacao = 'inativo' where id = $1", [paciente.id]);
  await esperarErro(reagendar(ana, id, `${diaDaqui(8)}T08:00`), 404, NAO_ENCONTRADO.paciente);
  assert.deepEqual(await marcadasDe(ana.id), [id, ocupada.id].sort());
});

test("dois reagendamentos cruzados do mesmo profissional não perdem consulta", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const outroPaciente = await criarPaciente(unidade);
  const dia = diaDaqui(7);
  const primeira = await marcar(ana, ana.id, paciente.id, `${dia}T08:00`);
  const segunda = await marcar(ana, ana.id, outroPaciente.id, `${dia}T09:00`);
  const fins = await Promise.allSettled([
    reagendar(ana, primeira.id, segunda.inicio),
    reagendar(ana, segunda.id, primeira.inicio),
  ]);
  assert.deepEqual(recusadas(fins).map(({ message }) => message), [OCUPADO, OCUPADO]);
  assert.deepEqual(await marcadasDe(ana.id), [primeira.id, segunda.id].sort());
});

// Segura cada insert de consulta até que os dois pedidos tenham cancelado a antiga.
function poolComEncontro(participantes: number): Pool {
  let faltam = participantes;
  let liberar = () => {};
  const todos = new Promise<void>((resolver) => {
    liberar = resolver;
  });
  return {
    query: pool.query.bind(pool),
    async connect() {
      const cliente = await pool.connect();
      return {
        async query(sql: string, valores?: unknown[]) {
          if (sql.includes("insert into agendamento")) {
            faltam -= 1;
            if (faltam === 0) liberar();
            await todos;
          }
          return cliente.query(sql, valores);
        },
        release: () => cliente.release(),
      };
    },
  } as unknown as Pool;
}

test("impasse entre reagendamentos cruzados do mesmo paciente vira 409 e nada se perde", async () => {
  const { unidade, ana, paciente } = await criarEquipeComExpediente();
  const bia = await criarMembro(unidade);
  await gravarExpediente(ana, bia.id, TODO_DIA);
  const dia = diaDaqui(7);
  const comAna = await marcar(ana, ana.id, paciente.id, `${dia}T08:00`);
  const comBia = await marcar(ana, bia.id, paciente.id, `${dia}T09:00`);
  const banco = poolComEncontro(2);
  const fins = await Promise.allSettled([
    reagendar(ana, comAna.id, comBia.inicio, banco),
    reagendar(ana, comBia.id, comAna.inicio, banco),
  ]);
  // o banco derruba um; o outro então encontra a consulta que o primeiro não cancelou
  assert.deepEqual(
    recusadas(fins).map(({ message }) => message).sort(),
    [AGENDA_MUDOU, PACIENTE_OCUPADO].sort(),
  );
  assert.deepEqual(await marcadasDe(ana.id), [comAna.id]);
  assert.deepEqual(await marcadasDe(bia.id), [comBia.id]);
});

test("carregarEsquemasAgenda acha os seis contratos a partir do diretório compilado", async () => {
  const esquemas = await carregarEsquemasAgenda(
    path.join(import.meta.dirname, "../dist/atendimento"),
  );
  assert.deepEqual(esquemas, {
    corpoPacienteRapido,
    corpoExpediente,
    corpoBloqueio,
    corpoAgendamento,
    corpoCancelamento,
    corpoReagendamento,
  });
});
