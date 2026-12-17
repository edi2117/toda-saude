import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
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
import { horariosDoExpediente, livres, motivoDeRecusa } from "../src/atendimento/horarios.ts";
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
