import "reflect-metadata";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NestFactory } from "@nestjs/core";
import type { INestApplication } from "@nestjs/common";
import type { IdentidadeToken, NovoLogin, PortasAutenticacao } from "../src/auth/portas.ts";
import { criarPool } from "../src/db/pool.ts";
import { migrar } from "../src/db/migrate.ts";
import { abrirBancoDescartavel, urlDoServidor } from "./banco-descartavel.ts";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SEMENTE = "95c1e000-0000-4000-8000-000000000095";
const OUTRO = "95c1e000-0000-4000-8000-000000000096";
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

type ModuloNest = {
  AppModule: {
    register(opcoes: {
      pool: unknown;
      portas: unknown;
      arquivos: unknown;
      arquivosUnidade: unknown;
      arquivosProfissional: unknown;
      arquivosPaciente: unknown;
    }): unknown;
  };
};

const arquivos = {
  async guardar() {},
  async apagar() {},
  async ler() {
    return null;
  },
  async obter() {
    return null;
  },
};

const tokens = new Map<string, IdentidadeToken>();
const contasCriadas: NovoLogin[] = [];
const portas: PortasAutenticacao = {
  async verificarToken(token) {
    return tokens.get(token) ?? null;
  },
  async lerUsuario() {
    throw new Error("não usado");
  },
  async criarUsuario(login) {
    contasCriadas.push(login);
    return { id: `conta-${randomUUID()}` };
  },
  async apagarUsuario() {},
  async atualizarLogin() {},
  async definirSenhaTemporaria() {},
  async lerAcoesRequeridas() {
    return [];
  },
};

let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;
let pool: ReturnType<typeof criarPool>;
let app: INestApplication;
let url = "";

function gerarCpf(semente: number): string {
  const base = String(100000000 + (semente % 899999999))
    .padStart(9, "0")
    .split("")
    .map(Number);
  let soma = 0;
  for (let i = 0; i < 9; i += 1) soma += base[i]! * (10 - i);
  let d1 = (soma * 10) % 11;
  if (d1 === 10) d1 = 0;
  const com1 = [...base, d1];
  soma = 0;
  for (let i = 0; i < 10; i += 1) soma += com1[i]! * (11 - i);
  let d2 = (soma * 10) % 11;
  if (d2 === 10) d2 = 0;
  return [...com1, d2].join("");
}

function paciente(semente: number, extras: Record<string, unknown> = {}) {
  return {
    nome: "Paciente Cliente",
    nascimento: "1988-05-14",
    cpf: gerarCpf(semente),
    telefone: "11987654321",
    email: `pac.${randomUUID()}@teste.local`,
    logradouro: "Av. Paulista",
    numero: "1000",
    bairro: "Bela Vista",
    municipio: "São Paulo",
    uf: "SP",
    criarAcesso: true,
    ...extras,
  };
}

function profissional(semente: number, extras: Record<string, unknown> = {}) {
  return {
    nome: "Ana Souza",
    email: `prof.${randomUUID()}@teste.local`,
    cbo: "225130",
    numeroConselho: "12345",
    ufConselho: "SP",
    unidade: "UBS Centro",
    equipe: "Equipe 1",
    microarea: "01",
    cpf: gerarCpf(semente + 50),
    cns: "",
    nascimento: "1990-01-15",
    sexo: "feminino",
    cor: "branca",
    etnia: "",
    naturalidade: "São Paulo",
    nacionalidade: "Brasil",
    escolaridade: "superior_completo",
    telefone: "11999999999",
    cep: "01310100",
    logradouro: "Rua A",
    numero: "10",
    complemento: "",
    bairro: "Centro",
    municipio: "São Paulo",
    uf: "SP",
    cnes: "",
    cnpj: "",
    tipoVinculo: "",
    cargaHoraria: null,
    ...extras,
  };
}

function usuarioGestao(perfil: "admin" | "gestor", extras: Record<string, unknown> = {}) {
  return {
    perfil,
    nome: perfil === "admin" ? "Admin Novo" : "Gestor Novo",
    nascimento: "1985-03-02",
    cpf: gerarCpf(perfil === "admin" ? 801 : 802),
    sexo: "F",
    telefone: "11988887777",
    email: `${perfil}.${randomUUID()}@teste.local`,
    ...extras,
  };
}

async function pedir(
  caminho: string,
  opcoes: { method?: string; corpo?: unknown; token?: string | null; multipart?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = {};
  if (opcoes.token !== null) headers.authorization = `Bearer ${opcoes.token ?? "tok-admin"}`;
  let body: string | FormData | undefined;
  if (opcoes.multipart) {
    const formulario = new FormData();
    for (const [chave, valor] of Object.entries(opcoes.multipart)) formulario.set(chave, valor);
    body = formulario;
  } else if (opcoes.corpo !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opcoes.corpo);
  }
  const resposta = await fetch(`${url}${caminho}`, {
    method: opcoes.method ?? (body ? "POST" : "GET"),
    headers,
    body,
  });
  const texto = await resposta.text();
  const json = texto ? JSON.parse(texto) : null;
  return { status: resposta.status, json };
}

async function subirNest() {
  const tsc = path.join(raiz, "services/api/node_modules/typescript/bin/tsc");
  if (!existsSync(tsc)) throw new Error("typescript não encontrado");
  const saida = path.join(raiz, "services/api", `.clientes-test-${process.pid}`);
  rmSync(saida, { recursive: true, force: true });
  execFileSync(
    process.execPath,
    [tsc, "-p", path.join(raiz, "services/api/tsconfig.json"), "--outDir", saida, "--incremental", "false"],
    { cwd: raiz, stdio: "pipe" },
  );
  const modulo = (await import(pathToFileURL(path.join(saida, "app.module.js")).href)) as {
    AppModule?: ModuloNest["AppModule"];
    default?: { AppModule?: ModuloNest["AppModule"] };
  };
  const AppModule = modulo.AppModule ?? modulo.default?.AppModule;
  if (!AppModule) throw new Error("AppModule não exportado");
  app = await NestFactory.create(
    AppModule.register({
      pool,
      portas,
      arquivos,
      arquivosUnidade: arquivos,
      arquivosProfissional: arquivos,
      arquivosPaciente: arquivos,
    }) as never,
    { logger: ["error"] },
  );
  await app.listen(0, "127.0.0.1");
  url = await app.getUrl();
  return saida;
}

let saidaNest = "";

before(async () => {
  banco = await abrirBancoDescartavel("todasaude_c96_");
  pool = criarPool(banco.url);
  await migrar(pool, raiz);
  tokens.set("tok-admin", {
    sub: "admin-c96",
    email: "admin.c96@teste.local",
    name: "Admin C96",
    papeis: ["gestao"],
  });
  tokens.set("tok-gestor", {
    sub: "gestor-c96",
    email: "gestor.c96@teste.local",
    name: "Gestor C96",
    papeis: ["gestao_unidade"],
  });
  saidaNest = await subirNest();
});

after(async () => {
  if (app) await app.close();
  if (pool) await pool.end();
  if (banco) await banco.apagar();
  if (saidaNest) rmSync(saidaNest, { recursive: true, force: true });
  const vivo = criarPool(urlDoServidor());
  try {
    const migracao = await vivo.query("select nome from schema_migracao where nome = '010_cliente.sql'");
    assert.equal(migracao.rowCount, 0);
  } finally {
    await vivo.end();
  }
});

test("GET /eu grava o admin e GET /clientes devolve a semente", async () => {
  const eu = await pedir("/eu");
  assert.equal(eu.status, 200);
  const admin = await pool.query<{ perfil: string; cliente_id: string | null }>(
    "select perfil, cliente_id from usuario where conta_id = 'admin-c96'",
  );
  assert.equal(admin.rows[0]?.perfil, "admin");
  assert.equal(admin.rows[0]?.cliente_id, null);

  await pool.query(
    `insert into cliente (id, nome, tipo) values ($1, 'AAA Cliente', 'empresa')`,
    [OUTRO],
  );
  const lista = await pedir("/clientes");
  assert.equal(lista.status, 200);
  assert.deepEqual(
    lista.json.map((item: { nome: string }) => item.nome),
    ["AAA Cliente", "Município de São Paulo"],
  );
  assert.equal(lista.json[1].id, SEMENTE);
});

test("POST sem cliente e com id inexistente respondem 400 e não criam conta", async () => {
  const antes = contasCriadas.length;
  const ausente = randomUUID();
  const casos = [
    await pedir("/pacientes", { corpo: paciente(11) }),
    await pedir("/pacientes", { corpo: paciente(12, { clienteId: ausente }) }),
    await pedir("/profissionais", { corpo: profissional(13) }),
    await pedir("/profissionais", { corpo: profissional(14, { clienteId: ausente }) }),
    await pedir("/gestao/usuarios", { corpo: usuarioGestao("gestor") }),
    await pedir("/gestao/usuarios", { corpo: usuarioGestao("gestor", { clienteId: ausente, cpf: gerarCpf(803), email: `g.${randomUUID()}@teste.local` }) }),
  ];
  for (const caso of casos) {
    assert.equal(caso.status, 400);
    assert.equal(caso.json.mensagem, "Escolha o cliente.");
  }
  const unidade = await pedir("/unidades", {
    multipart: {
      nome: "UBS Sem Cliente",
      endereco: "Rua 1",
      telefone: "1133334444",
      email: `ubs.${randomUUID()}@teste.local`,
      horarioDeFuncionamento: "8h às 17h",
    },
  });
  assert.equal(unidade.status, 400);
  assert.equal(unidade.json.mensagem, "Escolha o cliente.");
  const campanha = await pedir("/campanhas", {
    multipart: {
      titulo: "Campanha sem cliente",
      subtitulo: "Sub",
      descricao: "Descrição",
      inicio: "2026-01-01",
      fim: "2026-02-01",
      exibirNaWeb: "false",
    },
  });
  assert.equal(campanha.status, 400);
  assert.equal(campanha.json.mensagem, "Escolha o cliente.");
  assert.equal(contasCriadas.length, antes);
  const gravados = await pool.query("select count(*)::int as n from paciente");
  assert.equal(gravados.rows[0]?.n, 0);
});

test("cadastro do admin grava cliente e perfil", async () => {
  const unidade = await pedir("/unidades", {
    multipart: {
      nome: "UBS Cliente",
      endereco: "Rua 2",
      telefone: "1133335555",
      email: `ubs.ok.${randomUUID()}@teste.local`,
      horarioDeFuncionamento: "8h às 17h",
      responsavel: "Responsável",
      clienteId: SEMENTE,
    },
  });
  assert.equal(unidade.status, 201);
  assert.equal(unidade.json.clienteId, SEMENTE);

  const campanha = await pedir("/campanhas", {
    multipart: {
      titulo: "Campanha cliente",
      subtitulo: "Sub",
      descricao: "Descrição",
      inicio: "2026-03-01",
      fim: "2026-04-01",
      exibirNaWeb: "false",
      clienteId: SEMENTE,
    },
  });
  assert.equal(campanha.status, 201);
  const campanhaDb = await pool.query<{ cliente_id: string }>(
    "select cliente_id from campanha where id = $1",
    [campanha.json.id],
  );
  assert.equal(campanhaDb.rows[0]?.cliente_id, SEMENTE);

  const criado = await pedir("/pacientes", { corpo: paciente(21, { clienteId: SEMENTE }) });
  assert.equal(criado.status, 201);
  assert.equal(criado.json.clienteId, SEMENTE);
  const vinculo = await pool.query<{ perfil: string; cliente_id: string }>(
    `select u.perfil, u.cliente_id
     from paciente p join usuario u on u.id = p.usuario_id
     where p.id = $1`,
    [criado.json.id],
  );
  assert.equal(vinculo.rows[0]?.perfil, "paciente");
  assert.equal(vinculo.rows[0]?.cliente_id, SEMENTE);

  const ficha = await pedir(`/pacientes/${criado.json.id}`);
  assert.equal(ficha.status, 200);
  assert.equal(ficha.json.clienteId, SEMENTE);
  const unidadeLida = await pedir(`/unidades/${unidade.json.id}`);
  assert.equal(unidadeLida.json.clienteId, SEMENTE);

  const prof = await pedir("/profissionais", { corpo: profissional(22, { clienteId: SEMENTE }) });
  assert.equal(prof.status, 201);
  const profDb = await pool.query<{ perfil: string; cliente_id: string; ficha: string }>(
    `select u.perfil, u.cliente_id, p.cliente_id as ficha
     from profissional p join usuario u on u.id = p.usuario_id
     where p.id = $1`,
    [prof.json.id],
  );
  assert.equal(profDb.rows[0]?.perfil, "profissional");
  assert.equal(profDb.rows[0]?.cliente_id, SEMENTE);
  assert.equal(profDb.rows[0]?.ficha, SEMENTE);

  const semUsuario = await pedir("/pacientes", {
    corpo: paciente(23, { clienteId: SEMENTE, criarAcesso: false }),
  });
  assert.equal(semUsuario.status, 201);
  const senha = await pedir(`/pacientes/${semUsuario.json.id}/senha-temporaria`, { method: "POST" });
  assert.equal(senha.status, 200);
  const usuarioFicha = await pool.query<{ perfil: string; cliente_id: string }>(
    `select u.perfil, u.cliente_id
     from paciente p join usuario u on u.id = p.usuario_id
     where p.id = $1`,
    [semUsuario.json.id],
  );
  assert.equal(usuarioFicha.rows[0]?.perfil, "paciente");
  assert.equal(usuarioFicha.rows[0]?.cliente_id, SEMENTE);
});

test("POST /gestao/usuarios cobre gestor, admin e a senha", async () => {
  const gestor = await pedir("/gestao/usuarios", {
    corpo: usuarioGestao("gestor", { clienteId: SEMENTE }),
  });
  assert.equal(gestor.status, 201);
  assert.equal(gestor.json.senhaTemporaria.length, 16);
  assert.match(gestor.json.senhaTemporaria, new RegExp(`^[${ALFABETO}]+$`));
  const gestorDb = await pool.query<{ perfil: string; cliente_id: string }>(
    "select perfil, cliente_id from usuario where id = $1",
    [gestor.json.usuario.id],
  );
  assert.equal(gestorDb.rows[0]?.perfil, "gestor");
  assert.equal(gestorDb.rows[0]?.cliente_id, SEMENTE);

  const admin = await pedir("/gestao/usuarios", { corpo: usuarioGestao("admin") });
  assert.equal(admin.status, 201);
  const adminDb = await pool.query<{ perfil: string; cliente_id: string | null }>(
    "select perfil, cliente_id from usuario where id = $1",
    [admin.json.usuario.id],
  );
  assert.equal(adminDb.rows[0]?.perfil, "admin");
  assert.equal(adminDb.rows[0]?.cliente_id, null);

  const antes = contasCriadas.length;
  const adminComCliente = await pedir("/gestao/usuarios", {
    corpo: usuarioGestao("admin", {
      clienteId: SEMENTE,
      cpf: gerarCpf(804),
      email: `admin.cli.${randomUUID()}@teste.local`,
    }),
  });
  assert.equal(adminComCliente.status, 400);
  assert.equal(adminComCliente.json.mensagem, "Administrador não fica em cliente.");
  assert.equal(contasCriadas.length, antes);
});

test("alteração com clienteId, unidade de outro cliente e gestor", async () => {
  const pacienteCriado = await pedir("/pacientes", {
    corpo: paciente(31, { clienteId: SEMENTE, criarAcesso: false }),
  });
  assert.equal(pacienteCriado.status, 201);
  const patch = await pedir(`/pacientes/${pacienteCriado.json.id}`, {
    method: "PATCH",
    corpo: { ...paciente(31, { criarAcesso: false }), clienteId: SEMENTE },
  });
  assert.equal(patch.status, 400);
  assert.equal(patch.json.mensagem, "Cliente não muda neste cadastro.");

  const unidadeOutro = randomUUID();
  await pool.query(
    `insert into unidade (
       id, nome, endereco, telefone, email, horario_de_funcionamento, cliente_id
     ) values ($1, 'UBS Outro', 'Rua 3', '1133336666', $2, '8h às 17h', $3)`,
    [unidadeOutro, `outro.${randomUUID()}@teste.local`, OUTRO],
  );
  const comUnidade = await pedir("/pacientes", {
    corpo: paciente(32, { clienteId: SEMENTE, unidadeId: unidadeOutro, criarAcesso: true }),
  });
  assert.equal(comUnidade.status, 404);
  assert.equal(comUnidade.json.mensagem, "Unidade não encontrada.");
  const patchUnidade = await pedir(`/pacientes/${pacienteCriado.json.id}`, {
    method: "PATCH",
    corpo: paciente(31, { criarAcesso: false, unidadeId: unidadeOutro }),
  });
  assert.equal(patchUnidade.status, 404);
  assert.equal(patchUnidade.json.mensagem, "Unidade não encontrada.");

  const unidade = await pool.query<{ id: string }>(
    "select id from unidade where cliente_id = $1 limit 1",
    [SEMENTE],
  );
  const patchMultipart = await pedir(`/unidades/${unidade.rows[0]!.id}`, {
    method: "PATCH",
    multipart: {
      nome: "UBS Cliente",
      endereco: "Rua 2",
      telefone: "1133335555",
      email: "ubs-patch@teste.local",
      horarioDeFuncionamento: "8h às 17h",
      clienteId: SEMENTE,
    },
  });
  assert.equal(patchMultipart.status, 400);
  assert.equal(patchMultipart.json.mensagem, "Cliente não muda neste cadastro.");

  const gestorId = randomUUID();
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, 'gestor-c96', 'gestor.c96@teste.local', 'Gestor C96', 'gestor', 'ativo', 'gestor', $2)`,
    [gestorId, SEMENTE],
  );
  const antes = contasCriadas.length;
  const outroCliente = await pedir("/gestao/usuarios", {
    token: "tok-gestor",
    corpo: {
      perfil: "paciente",
      nome: "Paciente Gestor",
      nascimento: "1991-04-04",
      cpf: gerarCpf(805),
      sexo: "F",
      telefone: "11977776666",
      email: `pac.gestor.${randomUUID()}@teste.local`,
      logradouro: "Rua G",
      numero: "1",
      bairro: "Centro",
      municipio: "São Paulo",
      uf: "SP",
      cep: "01310100",
      clienteId: OUTRO,
    },
  });
  assert.equal(outroCliente.status, 403);
  assert.equal(outroCliente.json.mensagem, "Sem permissão para este cliente.");
  assert.equal(contasCriadas.length, antes);

  const proprio = await pedir("/gestao/usuarios", {
    token: "tok-gestor",
    corpo: {
      perfil: "paciente",
      nome: "Paciente Gestor",
      nascimento: "1991-04-04",
      cpf: gerarCpf(806),
      sexo: "F",
      telefone: "11977776666",
      email: `pac.gestor.ok.${randomUUID()}@teste.local`,
      logradouro: "Rua G",
      numero: "1",
      bairro: "Centro",
      municipio: "São Paulo",
      uf: "SP",
      cep: "01310100",
    },
  });
  assert.equal(proprio.status, 201);
  const ficha = await pool.query<{ cliente_id: string }>(
    "select cliente_id from paciente where id = $1",
    [proprio.json.ficha.id],
  );
  assert.equal(ficha.rows[0]?.cliente_id, SEMENTE);
});
