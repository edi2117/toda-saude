import "reflect-metadata";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NestFactory } from "@nestjs/core";
import { RequestMethod, type INestApplication, type LoggerService } from "@nestjs/common";
import { ErroHttp } from "../src/auth/erro.ts";
import type {
  IdentidadeToken,
  NovoLogin,
  PortasAutenticacao,
  UsuarioAdmin,
} from "../src/auth/portas.ts";
import { criarPool } from "../src/db/pool.ts";
import { migrar } from "../src/db/migrate.ts";
import { abrirBancoDescartavel } from "./banco-descartavel.ts";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(32),
]);

type ModuloNest = {
  AppModule: {
    register(opcoes: {
      pool: unknown;
      portas: unknown;
      arquivos: unknown;
      arquivosUnidade: unknown;
      arquivosProfissional: unknown;
      arquivosPaciente: unknown;
      arquivosCliente: unknown;
    }): { controllers: Array<new (...args: never[]) => unknown> };
  };
};

const objetos = new Map<string, { bytes: Buffer; tipo: string }>();
const arquivos = {
  async guardar({ chave, bytes, tipo }: { chave: string; bytes: Buffer; tipo: string }) {
    objetos.set(chave, { bytes, tipo });
  },
  async apagar({ chave }: { chave: string }) {
    objetos.delete(chave);
  },
  async ler({ chave }: { chave: string }) {
    const objeto = objetos.get(chave);
    return objeto ? { bytes: objeto.bytes } : null;
  },
  async obter({ chave }: { chave: string }) {
    return objetos.get(chave) ?? null;
  },
};

const tokens = new Map<string, IdentidadeToken>();
const contasOverride = new Map<string, UsuarioAdmin>();
const acoesOverride = new Map<string, string[]>();
const contasCriadas: NovoLogin[] = [];
const senhasDefinidas: Array<{ sub: string; senha: string }> = [];

let criarUsuarioOverride: ((login: NovoLogin) => Promise<{ id: string }>) | null = null;
let apagarUsuarioOverride: ((id: string) => Promise<void>) | null = null;
let definirSenhaOverride: ((sub: string, senha: string) => Promise<void>) | null = null;

let ErroHttpCompilado: typeof ErroHttp = ErroHttp;

const portas: PortasAutenticacao = {
  async verificarToken(token) {
    return tokens.get(token) ?? null;
  },
  async lerUsuario(sub) {
    const override = contasOverride.get(sub);
    if (override) return override;
    for (const item of tokens.values()) {
      if (item.sub === sub) {
        return {
          email: item.email,
          nome: item.name,
          papeis: item.papeis ?? [],
          senhaTemporaria: false,
        };
      }
    }
    throw new ErroHttpCompilado(502, "Não foi possível confirmar o login.");
  },
  async criarUsuario(login) {
    if (criarUsuarioOverride) return criarUsuarioOverride(login);
    contasCriadas.push(login);
    return { id: `conta-${randomUUID()}` };
  },
  async apagarUsuario(id) {
    if (apagarUsuarioOverride) return apagarUsuarioOverride(id);
  },
  async atualizarLogin() {},
  async definirSenhaTemporaria() {},
  async definirSenhaDefinitiva(sub, senha) {
    if (definirSenhaOverride) return definirSenhaOverride(sub, senha);
    senhasDefinidas.push({ sub, senha });
  },
  async lerAcoesRequeridas(sub) {
    const override = acoesOverride.get(sub);
    if (override) return override;
    const conta = contasOverride.get(sub);
    return conta?.senhaTemporaria ? ["UPDATE_PASSWORD"] : [];
  },
};

const logsWarn: string[] = [];
const logsError: string[] = [];
const loggerCaptura: LoggerService = {
  log() {},
  error(message: unknown) {
    logsError.push(String(message));
  },
  warn(message: unknown) {
    logsWarn.push(String(message));
  },
  debug() {},
  verbose() {},
  fatal(message: unknown) {
    logsError.push(String(message));
  },
};

let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;
let pool: ReturnType<typeof criarPool>;
let app: INestApplication;
let url = "";
let saidaCompilada = "";
let controllersRegistrados: Array<new (...args: never[]) => unknown> = [];
let stubAuthServer: http.Server;
let stubAuthUrl = "";
const databaseUrlAnterior = process.env.DATABASE_URL;
const autenticacaoUrlAnterior = process.env.AUTENTICACAO_URL;

let adminUsuarioId = "";
let clienteAId = "";
let clienteBId = "";
let gestorAUsuarioId = "";
let gestorBUsuarioId = "";
let unidadeAId = "";
let unidadeBId = "";
let unidadeBEmail = "";
let pacienteAId = "";
let pacienteAUsuarioId = "";
let pacienteBId = "";
let pacienteBUsuarioId = "";
let pacienteBCpf = "";
let pacienteBEmail = "";
let pacienteBNome = "";
let profissionalAId = "";
let profissionalAUsuarioId = "";
let profissionalBId = "";
let profissionalBEmail = "";
let profissionalBNome = "";
let campanhaAId = "";
let campanhaBId = "";

let seqCpf = 1000;
function gerarCpf(semente?: number): string {
  const n = semente ?? ++seqCpf;
  const base = String(100000000 + (n % 899999999))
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

function dadosPaciente(extras: Record<string, unknown> = {}) {
  return {
    nome: `Paciente ${randomUUID().slice(0, 6)}`,
    nascimento: "1988-05-14",
    cpf: gerarCpf(),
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

function dadosProfissional(extras: Record<string, unknown> = {}) {
  return {
    nome: `Profissional ${randomUUID().slice(0, 6)}`,
    email: `prof.${randomUUID()}@teste.local`,
    cbo: "225130",
    numeroConselho: String(10000 + Math.floor(Math.random() * 80000)),
    ufConselho: "SP",
    unidade: "UBS Centro",
    equipe: "Equipe 1",
    microarea: "01",
    cpf: gerarCpf(),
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

function dadosCliente(extras: Record<string, string | Blob> = {}) {
  return {
    nome: `Cliente ${randomUUID().slice(0, 6)}`,
    tipo: "empresa",
    endereco: "Rua do Cliente, 10",
    telefone: "1133331212",
    email: `cliente.${randomUUID()}@teste.local`,
    imagem: new Blob([JPEG], { type: "image/jpeg" }),
    ...extras,
  };
}

async function pedir(
  caminho: string,
  opcoes: {
    method?: string;
    corpo?: unknown;
    token?: string | null;
    cookie?: string;
    multipart?: Record<string, string | Blob>;
  } = {},
) {
  const headers: Record<string, string> = {};
  if (opcoes.token !== null) headers.authorization = `Bearer ${opcoes.token ?? "tok-admin"}`;
  if (opcoes.cookie) headers.cookie = opcoes.cookie;
  let body: string | FormData | undefined;
  if (opcoes.multipart) {
    const formulario = new FormData();
    for (const [chave, valor] of Object.entries(opcoes.multipart)) {
      if (typeof valor === "string") formulario.set(chave, valor);
      else formulario.set(chave, valor, "foto.jpg");
    }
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
  const tipo = resposta.headers.get("content-type") ?? "";
  if (tipo.startsWith("image/")) {
    const bytes = Buffer.from(await resposta.arrayBuffer());
    return { status: resposta.status, json: null as any, headers: resposta.headers, bytes };
  }
  const texto = await resposta.text();
  let json: any = null;
  if (texto) {
    try {
      json = JSON.parse(texto);
    } catch {
      json = texto;
    }
  }
  return { status: resposta.status, json, headers: resposta.headers, bytes: Buffer.from(texto) };
}

function subirStubAutenticacao(): Promise<http.Server> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        const corpoTexto = Buffer.concat(chunks).toString("utf8");
        const corpo = corpoTexto ? JSON.parse(corpoTexto) : {};
        if (req.method === "POST" && req.url === "/v1/sessoes") {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              token: "tok-stub-paciente",
              papel: "cidadao",
              expiraEm: new Date(Date.now() + 600_000).toISOString(),
            }),
          );
          return;
        }
        if (req.method === "PUT" && req.url?.startsWith("/v1/contas/") && req.url.endsWith("/senha")) {
          if (corpo.senha === "SenhaTemp123!") {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(
              JSON.stringify({
                codigo: "senha_repetida",
                mensagem: "A senha nova precisa ser diferente da temporária.",
              }),
            );
            return;
          }
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: true }));
          return;
        }
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ mensagem: "nao encontrado" }));
      });
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        stubAuthUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve(server);
    });
  });
}

before(async () => {
  banco = await abrirBancoDescartavel("t98_iso");
  pool = criarPool(banco.url);
  await migrar(pool);

  stubAuthServer = await subirStubAutenticacao();
  process.env.DATABASE_URL = banco.url;
  process.env.AUTENTICACAO_URL = stubAuthUrl;

  const tsc = path.join(raiz, "services/api/node_modules/typescript/bin/tsc");
  if (!existsSync(tsc)) throw new Error("typescript não encontrado");
  saidaCompilada = path.join(raiz, "services/api", `.clientes-isolamento-test-${process.pid}`);
  rmSync(saidaCompilada, { recursive: true, force: true });
  execFileSync(
    process.execPath,
    [
      tsc,
      "-p",
      path.join(raiz, "services/api/tsconfig.json"),
      "--outDir",
      saidaCompilada,
      "--incremental",
      "false",
    ],
    { cwd: raiz, stdio: "pipe" },
  );

  const erroMod = (await import(pathToFileURL(path.join(saidaCompilada, "auth/erro.js")).href)) as {
    ErroHttp?: typeof ErroHttp;
    default?: { ErroHttp?: typeof ErroHttp };
  };
  ErroHttpCompilado = erroMod.ErroHttp ?? erroMod.default?.ErroHttp ?? ErroHttp;

  const modulo = (await import(pathToFileURL(path.join(saidaCompilada, "app.module.js")).href)) as {
    AppModule?: ModuloNest["AppModule"];
    default?: { AppModule?: ModuloNest["AppModule"] };
  };
  const AppModule = modulo.AppModule ?? modulo.default?.AppModule;
  if (!AppModule) throw new Error("AppModule não exportado");

  const dynamicModule = AppModule.register({
    pool,
    portas,
    arquivos,
    arquivosUnidade: arquivos,
    arquivosProfissional: arquivos,
    arquivosPaciente: arquivos,
    arquivosCliente: arquivos,
  });
  controllersRegistrados = dynamicModule.controllers;

  app = await NestFactory.create(dynamicModule, { logger: loggerCaptura });
  await app.listen(0, "127.0.0.1");
  url = await app.getUrl();

  // Admin base
  tokens.set("tok-admin", {
    sub: "conta-admin",
    email: "admin.iso@teste.local",
    name: "Admin Iso",
    papeis: ["gestao"],
  });
  adminUsuarioId = randomUUID();
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, 'conta-admin', 'admin.iso@teste.local', 'Admin Iso', 'administrador', 'ativo', 'admin', null)`,
    [adminUsuarioId],
  );

  // Clientes A e B
  const cA = await pedir("/clientes", {
    method: "POST",
    multipart: dadosCliente({ nome: "Cliente Alpha" }),
  });
  assert.equal(cA.status, 201);
  clienteAId = cA.json.id;

  const cB = await pedir("/clientes", {
    method: "POST",
    multipart: dadosCliente({ nome: "Cliente Beta" }),
  });
  assert.equal(cB.status, 201);
  clienteBId = cB.json.id;

  // Gestores A e B
  tokens.set("tok-gestor-a", {
    sub: "conta-gestor-a",
    email: "gestor.a@teste.local",
    name: "Gestor Alpha",
    papeis: ["gestao_unidade"],
  });
  gestorAUsuarioId = randomUUID();
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, 'conta-gestor-a', 'gestor.a@teste.local', 'Gestor Alpha', 'gestor', 'ativo', 'gestor', $2)`,
    [gestorAUsuarioId, clienteAId],
  );

  tokens.set("tok-gestor-b", {
    sub: "conta-gestor-b",
    email: "gestor.b@teste.local",
    name: "Gestor Beta",
    papeis: ["gestao_unidade"],
  });
  gestorBUsuarioId = randomUUID();
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, 'conta-gestor-b', 'gestor.b@teste.local', 'Gestor Beta', 'gestor', 'ativo', 'gestor', $2)`,
    [gestorBUsuarioId, clienteBId],
  );

  // Unidades A e B (com foto)
  const uA = await pedir("/unidades", {
    method: "POST",
    multipart: {
      nome: "UBS Alpha Central",
      endereco: "Rua Alpha, 10",
      telefone: "1133330001",
      email: "ubs.alpha@teste.local",
      horarioDeFuncionamento: "8h às 17h",
      clienteId: clienteAId,
      imagem: new Blob([JPEG], { type: "image/jpeg" }),
    },
  });
  assert.equal(uA.status, 201);
  unidadeAId = uA.json.id;

  unidadeBEmail = "ubs.beta@teste.local";
  const uB = await pedir("/unidades", {
    method: "POST",
    multipart: {
      nome: "UBS Beta Sul",
      endereco: "Rua Beta, 20",
      telefone: "1133330002",
      email: unidadeBEmail,
      horarioDeFuncionamento: "8h às 17h",
      clienteId: clienteBId,
      imagem: new Blob([JPEG], { type: "image/jpeg" }),
    },
  });
  assert.equal(uB.status, 201);
  unidadeBId = uB.json.id;

  // Pacientes A e B (com foto)
  const pA = await pedir("/pacientes", {
    corpo: dadosPaciente({
      nome: "Maria Alpha",
      clienteId: clienteAId,
      unidadeId: unidadeAId,
      criarAcesso: true,
    }),
  });
  assert.equal(pA.status, 201);
  pacienteAId = pA.json.id;
  pacienteAUsuarioId = (
    await pool.query<{ usuario_id: string }>("select usuario_id from paciente where id = $1", [
      pacienteAId,
    ])
  ).rows[0]!.usuario_id;
  const fotoPA = await pedir(`/pacientes/${pacienteAId}/foto`, {
    method: "POST",
    multipart: { foto: new Blob([JPEG], { type: "image/jpeg" }) },
  });
  assert.equal(fotoPA.status, 200);

  pacienteBNome = "Carlos Beta Exclusivo";
  pacienteBCpf = gerarCpf(9001);
  pacienteBEmail = "carlos.beta@teste.local";
  const pB = await pedir("/pacientes", {
    corpo: dadosPaciente({
      nome: pacienteBNome,
      cpf: pacienteBCpf,
      email: pacienteBEmail,
      clienteId: clienteBId,
      unidadeId: unidadeBId,
      criarAcesso: true,
    }),
  });
  assert.equal(pB.status, 201);
  pacienteBId = pB.json.id;
  pacienteBUsuarioId = (
    await pool.query<{ usuario_id: string }>("select usuario_id from paciente where id = $1", [
      pacienteBId,
    ])
  ).rows[0]!.usuario_id;
  const fotoPB = await pedir(`/pacientes/${pacienteBId}/foto`, {
    method: "POST",
    multipart: { foto: new Blob([JPEG], { type: "image/jpeg" }) },
  });
  assert.equal(fotoPB.status, 200);

  // Profissionais A e B (com foto)
  const profA = await pedir("/profissionais", {
    corpo: dadosProfissional({
      nome: "Dra. Helena Alpha",
      unidade: "UBS Alpha Central",
      cbo: "225130",
      clienteId: clienteAId,
    }),
  });
  assert.equal(profA.status, 201);
  profissionalAId = profA.json.id;
  profissionalAUsuarioId = (
    await pool.query<{ usuario_id: string }>("select usuario_id from profissional where id = $1", [
      profissionalAId,
    ])
  ).rows[0]!.usuario_id;
  const fotoProfA = await pedir(`/profissionais/${profissionalAId}/foto`, {
    method: "POST",
    multipart: { foto: new Blob([PNG], { type: "image/png" }) },
  });
  assert.equal(fotoProfA.status, 200);

  profissionalBNome = "Dr. Roberto Beta";
  profissionalBEmail = "roberto.beta@teste.local";
  const profB = await pedir("/profissionais", {
    corpo: dadosProfissional({
      nome: profissionalBNome,
      email: profissionalBEmail,
      unidade: "UBS Beta Especializada",
      cbo: "223208",
      clienteId: clienteBId,
    }),
  });
  assert.equal(profB.status, 201);
  profissionalBId = profB.json.id;
  const fotoProfB = await pedir(`/profissionais/${profissionalBId}/foto`, {
    method: "POST",
    multipart: { foto: new Blob([PNG], { type: "image/png" }) },
  });
  assert.equal(fotoProfB.status, 200);

  // Campanhas A e B (com imagem)
  const campA = await pedir("/campanhas", {
    method: "POST",
    multipart: {
      titulo: "Campanha Alpha",
      subtitulo: "Vacinação Alpha",
      descricao: "Campanha exclusiva de Alpha",
      inicio: "2026-06-01",
      fim: "2026-06-30",
      exibirNaWeb: "true",
      clienteId: clienteAId,
      imagem: new Blob([JPEG], { type: "image/jpeg" }),
    },
  });
  assert.equal(campA.status, 201);
  campanhaAId = campA.json.id;

  const campB = await pedir("/campanhas", {
    method: "POST",
    multipart: {
      titulo: "Campanha Beta",
      subtitulo: "Vacinação Beta",
      descricao: "Campanha exclusiva de Beta",
      inicio: "2026-06-01",
      fim: "2026-06-30",
      exibirNaWeb: "true",
      clienteId: clienteBId,
      imagem: new Blob([JPEG], { type: "image/jpeg" }),
    },
  });
  assert.equal(campB.status, 201);
  campanhaBId = campB.json.id;
});

after(async () => {
  app?.getHttpServer()?.closeAllConnections?.();
  await app?.close();
  stubAuthServer?.closeAllConnections?.();
  await new Promise<void>((resolve) => stubAuthServer?.close(() => resolve()));
  if (databaseUrlAnterior === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = databaseUrlAnterior;
  if (autenticacaoUrlAnterior === undefined) delete process.env.AUTENTICACAO_URL;
  else process.env.AUTENTICACAO_URL = autenticacaoUrlAnterior;
  await pool?.end();
  await banco?.apagar();
  if (saidaCompilada) rmSync(saidaCompilada, { recursive: true, force: true });
  for (const handle of (process as unknown as { _getActiveHandles?: () => unknown[] })._getActiveHandles?.() ?? []) {
    const sock = handle as { constructor?: { name?: string }; remotePort?: number; unref?: () => void };
    if (sock?.constructor?.name === "Socket" && sock.remotePort === 6379) {
      sock.unref?.();
    }
  }
});

test("listas e buscas isolam clientes, GET /cbos é global e admin vê clienteNome", async () => {
  const clientesA = await pedir("/clientes", { token: "tok-gestor-a" });
  assert.equal(clientesA.status, 200);
  assert.deepEqual(
    clientesA.json.map((item: { id: string }) => item.id),
    [clienteAId],
  );

  const pacientesA = await pedir("/pacientes", { token: "tok-gestor-a" });
  assert.equal(pacientesA.status, 200);
  assert.ok(pacientesA.json.length >= 1);
  assert.ok(pacientesA.json.every((item: { clienteId: string }) => item.clienteId === clienteAId));
  assert.equal(
    pacientesA.json.some((item: { id: string }) => item.id === pacienteBId),
    false,
  );

  const profissionaisA = await pedir("/profissionais", { token: "tok-gestor-a" });
  assert.equal(profissionaisA.status, 200);
  assert.ok(profissionaisA.json.length >= 1);
  assert.ok(
    profissionaisA.json.every((item: { clienteId: string }) => item.clienteId === clienteAId),
  );
  assert.equal(
    profissionaisA.json.some((item: { id: string }) => item.id === profissionalBId),
    false,
  );

  const unidadesA = await pedir("/unidades", { token: "tok-gestor-a" });
  assert.equal(unidadesA.status, 200);
  assert.ok(unidadesA.json.length >= 1);
  assert.ok(unidadesA.json.every((item: { clienteId: string }) => item.clienteId === clienteAId));
  assert.equal(
    unidadesA.json.some((item: { id: string }) => item.id === unidadeBId),
    false,
  );

  const campanhasA = await pedir("/campanhas", { token: "tok-gestor-a" });
  assert.equal(campanhasA.status, 200);
  assert.ok(campanhasA.json.length >= 1);
  assert.ok(campanhasA.json.every((item: { clienteId: string }) => item.clienteId === clienteAId));
  assert.equal(
    campanhasA.json.some((item: { id: string }) => item.id === campanhaBId),
    false,
  );

  const usuariosA = await pedir("/gestao/usuarios", { token: "tok-gestor-a" });
  assert.equal(usuariosA.status, 200);
  assert.ok(usuariosA.json.length >= 1);
  assert.ok(usuariosA.json.every((item: { clienteId: string }) => item.clienteId === clienteAId));
  assert.equal(
    usuariosA.json.some((item: { perfil: string }) => item.perfil === "admin"),
    false,
  );

  // Buscas textuais não vazam itens de B (incluindo OR em profissionais)
  const buscaPacB = await pedir(
    `/pacientes?q=${encodeURIComponent(pacienteBNome)}&situacao=ativo`,
    { token: "tok-gestor-a" },
  );
  assert.equal(buscaPacB.status, 200);
  assert.equal(buscaPacB.json.length, 0);

  const buscaProfNome = await pedir(
    `/profissionais?q=${encodeURIComponent(profissionalBNome)}`,
    { token: "tok-gestor-a" },
  );
  assert.equal(buscaProfNome.status, 200);
  assert.equal(buscaProfNome.json.length, 0);

  const buscaProfUnidade = await pedir(
    `/profissionais?q=${encodeURIComponent("Beta Especializada")}`,
    { token: "tok-gestor-a" },
  );
  assert.equal(buscaProfUnidade.status, 200);
  assert.equal(buscaProfUnidade.json.length, 0);

  const buscaProfPapel = await pedir(`/profissionais?q=${encodeURIComponent("odontologia")}`, {
    token: "tok-gestor-a",
  });
  assert.equal(buscaProfPapel.status, 200);
  assert.equal(buscaProfPapel.json.length, 0);

  const buscaUnidadeB = await pedir(`/unidades?q=${encodeURIComponent("UBS Beta Sul")}`, {
    token: "tok-gestor-a",
  });
  assert.equal(buscaUnidadeB.status, 200);
  assert.equal(buscaUnidadeB.json.length, 0);

  // GET /cbos é global
  const cbos = await pedir("/cbos", { token: "tok-gestor-a" });
  assert.equal(cbos.status, 200);
  assert.ok(Array.isArray(cbos.json) && cbos.json.length > 0);
  const cboUm = await pedir("/cbos/225130", { token: "tok-gestor-a" });
  assert.equal(cboUm.status, 200);

  // Admin vê clienteNome nas listas
  for (const rota of [
    "/pacientes",
    "/profissionais",
    "/unidades",
    "/campanhas",
    "/gestao/usuarios",
  ]) {
    const res = await pedir(rota);
    assert.equal(res.status, 200, rota);
    const temAlpha = res.json.some(
      (item: { clienteNome?: string | null }) => item.clienteNome === "Cliente Alpha",
    );
    const temBeta = res.json.some(
      (item: { clienteNome?: string | null }) => item.clienteNome === "Cliente Beta",
    );
    assert.equal(temAlpha, true, `${rota} sem Cliente Alpha`);
    assert.equal(temBeta, true, `${rota} sem Cliente Beta`);
  }
});

test("rotas com :id do cliente B respondem 404 sem gravar linha nem objeto no MinIO", async () => {
  const objetosAntes = objetos.size;
  const auditoriaAntes = (
    await pool.query<{ n: number }>("select count(*)::int as n from auditoria")
  ).rows[0]!.n;

  // Clientes
  assert.equal((await pedir(`/clientes/${clienteBId}`, { token: "tok-gestor-a" })).status, 404);
  assert.equal((await pedir(`/clientes/${clienteBId}/foto`, { token: "tok-gestor-a" })).status, 404);
  assert.equal(
    (
      await pedir(`/clientes/${clienteBId}`, {
        method: "PATCH",
        token: "tok-gestor-a",
        multipart: {
          nome: "Hack",
          tipo: "empresa",
          endereco: "Rua X",
          telefone: "11999990000",
          email: "hack@teste.local",
        },
      })
    ).status,
    403,
  );
  const fotoClienteA = await pedir(`/clientes/${clienteAId}/foto`, { token: "tok-gestor-a" });
  assert.equal(fotoClienteA.status, 200);
  assert.equal(fotoClienteA.headers.get("cache-control"), "private, no-store");
  assert.equal(fotoClienteA.headers.get("x-content-type-options"), "nosniff");

  // Unidades
  assert.equal((await pedir(`/unidades/${unidadeBId}`, { token: "tok-gestor-a" })).status, 404);
  assert.equal(
    (
      await pedir(`/unidades/${unidadeBId}`, {
        method: "PATCH",
        token: "tok-gestor-a",
        multipart: {
          nome: "UBS Hack",
          endereco: "Rua X",
          telefone: "1133339999",
          email: "hack.ubs@teste.local",
          horarioDeFuncionamento: "8h às 17h",
        },
      })
    ).status,
    404,
  );
  assert.equal((await pedir(`/unidades/${unidadeBId}/foto`, { token: "tok-gestor-a" })).status, 404);
  assert.equal((await pedir(`/unidades/${unidadeAId}/foto`, { token: null })).status, 401);
  const fotoUnidadeA = await pedir(`/unidades/${unidadeAId}/foto`, { token: "tok-gestor-a" });
  assert.equal(fotoUnidadeA.status, 200);
  assert.equal(fotoUnidadeA.headers.get("cache-control"), "private, no-store");
  assert.equal(fotoUnidadeA.headers.get("x-content-type-options"), "nosniff");

  // Campanhas
  assert.equal(
    (await pedir(`/campanhas/${campanhaBId}/imagem`, { token: "tok-gestor-a" })).status,
    404,
  );
  const imgCampA = await pedir(`/campanhas/${campanhaAId}/imagem`, { token: "tok-gestor-a" });
  assert.equal(imgCampA.status, 200);
  assert.equal(imgCampA.headers.get("cache-control"), "private, max-age=300");

  // Pacientes
  assert.equal((await pedir(`/pacientes/${pacienteBId}`, { token: "tok-gestor-a" })).status, 404);
  assert.equal(
    (
      await pedir(`/pacientes/${pacienteBId}`, {
        method: "PATCH",
        token: "tok-gestor-a",
        corpo: dadosPaciente({ criarAcesso: false }),
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await pedir(`/pacientes/${pacienteBId}/situacao`, {
        method: "PATCH",
        token: "tok-gestor-a",
        corpo: { situacao: "inativo", motivo: "Invasão" },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await pedir(`/pacientes/${pacienteBId}/convenio`, {
        method: "PUT",
        token: "tok-gestor-a",
        corpo: { operadora: "Unimed", numeroCarteira: "123", plano: "Basico" },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await pedir(`/pacientes/${pacienteBId}/foto`, {
        method: "POST",
        token: "tok-gestor-a",
        multipart: { foto: new Blob([JPEG], { type: "image/jpeg" }) },
      })
    ).status,
    404,
  );
  assert.equal(
    (await pedir(`/pacientes/${pacienteBId}/foto`, { method: "DELETE", token: "tok-gestor-a" }))
      .status,
    404,
  );
  assert.equal(
    (await pedir(`/pacientes/${pacienteBId}/foto`, { token: "tok-gestor-a" })).status,
    404,
  );
  assert.equal(
    (await pedir(`/pacientes/${pacienteBId}/prontuario`, { token: "tok-gestor-a" })).status,
    404,
  );
  assert.equal(
    (
      await pedir(`/pacientes/${pacienteBId}/prontuario/demo`, {
        method: "POST",
        token: "tok-gestor-a",
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await pedir(`/pacientes/${pacienteBId}/senha-temporaria`, {
        method: "POST",
        token: "tok-gestor-a",
      })
    ).status,
    404,
  );

  // Profissionais
  assert.equal(
    (await pedir(`/profissionais/${profissionalBId}`, { token: "tok-gestor-a" })).status,
    404,
  );
  assert.equal(
    (
      await pedir(`/profissionais/${profissionalBId}`, {
        method: "PATCH",
        token: "tok-gestor-a",
        corpo: dadosProfissional({ nome: "Hack Prof" }),
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await pedir(`/profissionais/${profissionalBId}/foto`, {
        method: "POST",
        token: "tok-gestor-a",
        multipart: { foto: new Blob([PNG], { type: "image/png" }) },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await pedir(`/profissionais/${profissionalBId}/foto`, {
        method: "DELETE",
        token: "tok-gestor-a",
      })
    ).status,
    404,
  );
  assert.equal(
    (await pedir(`/profissionais/${profissionalBId}/foto`, { token: "tok-gestor-a" })).status,
    404,
  );
  assert.equal(
    (
      await pedir(`/profissionais/${profissionalBId}/senha-temporaria`, {
        method: "POST",
        token: "tok-gestor-a",
      })
    ).status,
    404,
  );

  // Usuários (inativar usuário de outro cliente)
  assert.equal(
    (
      await pedir(`/gestao/usuarios/${pacienteBUsuarioId}/inativar`, {
        method: "POST",
        token: "tok-gestor-a",
        corpo: { motivo: "Invasão" },
      })
    ).status,
    404,
  );

  // Nenhum objeto novo no MinIO, nenhuma auditoria nova, foto e linha de B intactas
  assert.equal(objetos.size, objetosAntes);
  const auditoriaDepois = (
    await pool.query<{ n: number }>("select count(*)::int as n from auditoria")
  ).rows[0]!.n;
  assert.equal(auditoriaDepois, auditoriaAntes);
  assert.equal((await pedir(`/pacientes/${pacienteBId}/foto`, { token: "tok-gestor-b" })).status, 200);
  assert.equal(
    (await pedir(`/profissionais/${profissionalBId}/foto`, { token: "tok-gestor-b" })).status,
    200,
  );
  const sitUsrB = (
    await pool.query<{ situacao: string }>("select situacao from usuario where id = $1", [
      pacienteBUsuarioId,
    ])
  ).rows[0]!.situacao;
  assert.equal(sitUsrB, "ativo");
});

test("unidadeId no paciente é conferido antes da unicidade e respeita o cliente", async () => {
  const unidadeInexistente = randomUUID();

  // Gestor A com unidade de B no POST e no PATCH -> 404
  const postOutra = await pedir("/pacientes", {
    token: "tok-gestor-a",
    corpo: dadosPaciente({ unidadeId: unidadeBId }),
  });
  assert.equal(postOutra.status, 404);
  assert.equal(postOutra.json.mensagem, "Unidade não encontrada.");

  const patchOutra = await pedir(`/pacientes/${pacienteAId}`, {
    method: "PATCH",
    token: "tok-gestor-a",
    corpo: dadosPaciente({ criarAcesso: false, unidadeId: unidadeBId }),
  });
  assert.equal(patchOutra.status, 404);
  assert.equal(patchOutra.json.mensagem, "Unidade não encontrada.");

  // Gestor A com unidade inexistente -> 404 (igual com CPF livre ou CPF já existente!)
  const livreInexistente = await pedir("/pacientes", {
    token: "tok-gestor-a",
    corpo: dadosPaciente({ unidadeId: unidadeInexistente }),
  });
  assert.equal(livreInexistente.status, 404);
  assert.equal(livreInexistente.json.mensagem, "Unidade não encontrada.");

  const cpfDuplicadoInexistente = await pedir("/pacientes", {
    token: "tok-gestor-a",
    corpo: dadosPaciente({ cpf: pacienteBCpf, unidadeId: unidadeInexistente }),
  });
  assert.equal(cpfDuplicadoInexistente.status, livreInexistente.status);
  assert.equal(cpfDuplicadoInexistente.json.mensagem, livreInexistente.json.mensagem);

  // Admin com unidade inexistente -> 400
  const adminInexistente = await pedir("/pacientes", {
    corpo: dadosPaciente({ clienteId: clienteAId, unidadeId: unidadeInexistente }),
  });
  assert.equal(adminInexistente.status, 400);
  assert.equal(adminInexistente.json.mensagem, "Unidade informada não existe.");
});

test("clienteId na criação (400/403 antes de criarUsuario) e proibido em todo PATCH/PUT", async () => {
  const criadasAntes = contasCriadas.length;

  // Admin sem clienteId -> 400 sem chamar criarUsuario
  assert.equal(
    (await pedir("/pacientes", { corpo: dadosPaciente({ criarAcesso: true }) })).status,
    400,
  );
  assert.equal((await pedir("/profissionais", { corpo: dadosProfissional() })).status, 400);
  assert.equal(
    (
      await pedir("/gestao/usuarios", {
        corpo: {
          perfil: "gestor",
          nome: "Gestor Sem Cliente",
          nascimento: "1985-03-02",
          cpf: gerarCpf(),
          sexo: "F",
          telefone: "11988887777",
          email: `gsc.${randomUUID()}@teste.local`,
        },
      })
    ).status,
    400,
  );
  assert.equal(contasCriadas.length, criadasAntes);

  // Gestor A enviando clienteId de B -> 403 sem chamar criarUsuario
  assert.equal(
    (
      await pedir("/pacientes", {
        token: "tok-gestor-a",
        corpo: dadosPaciente({ criarAcesso: true, clienteId: clienteBId }),
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await pedir("/profissionais", {
        token: "tok-gestor-a",
        corpo: dadosProfissional({ clienteId: clienteBId }),
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await pedir("/gestao/usuarios", {
        token: "tok-gestor-a",
        corpo: {
          perfil: "paciente",
          nome: "Pac Outro",
          nascimento: "1991-04-04",
          cpf: gerarCpf(),
          sexo: "F",
          telefone: "11977776666",
          email: `po.${randomUUID()}@teste.local`,
          logradouro: "Rua G",
          numero: "1",
          bairro: "Centro",
          municipio: "São Paulo",
          uf: "SP",
          cep: "01310100",
          clienteId: clienteBId,
        },
      })
    ).status,
    403,
  );
  assert.equal(contasCriadas.length, criadasAntes);

  // Gestor A enviando o próprio clienteId segue o cadastro
  const unidadeGestor = await pedir("/unidades", {
    method: "POST",
    token: "tok-gestor-a",
    multipart: {
      nome: "UBS Gestor Proprio",
      endereco: "Rua Propria, 5",
      telefone: "1133337777",
      email: `ubs.prop.${randomUUID()}@teste.local`,
      horarioDeFuncionamento: "8h às 17h",
      clienteId: clienteAId,
    },
  });
  assert.equal(unidadeGestor.status, 201);

  const campanhaGestor = await pedir("/campanhas", {
    method: "POST",
    token: "tok-gestor-a",
    multipart: {
      titulo: "Campanha Gestor Proprio",
      subtitulo: "Sub",
      descricao: "Desc",
      inicio: "2026-07-01",
      fim: "2026-07-10",
      exibirNaWeb: "false",
      clienteId: clienteAId,
    },
  });
  assert.equal(campanhaGestor.status, 201);

  // Todo PATCH e PUT recusa clienteId no corpo bruto com 400
  const recusas = [
    await pedir(`/pacientes/${pacienteAId}`, {
      method: "PATCH",
      corpo: { ...dadosPaciente({ criarAcesso: false }), clienteId: clienteBId },
    }),
    await pedir(`/pacientes/${pacienteAId}/situacao`, {
      method: "PATCH",
      corpo: { situacao: "ativo", clienteId: clienteBId },
    }),
    await pedir(`/pacientes/${pacienteAId}/convenio`, {
      method: "PUT",
      corpo: { operadora: "Unimed", numeroCarteira: "123", clienteId: clienteBId },
    }),
    await pedir(`/profissionais/${profissionalAId}`, {
      method: "PATCH",
      corpo: { ...dadosProfissional(), clienteId: clienteBId },
    }),
    await pedir(`/unidades/${unidadeAId}`, {
      method: "PATCH",
      multipart: {
        nome: "UBS Alpha Central",
        endereco: "Rua Alpha, 10",
        telefone: "1133330001",
        email: "ubs.alpha@teste.local",
        horarioDeFuncionamento: "8h às 17h",
        clienteId: clienteBId,
      },
    }),
    await pedir(`/clientes/${clienteAId}`, {
      method: "PATCH",
      multipart: {
        nome: "Cliente Alpha",
        tipo: "empresa",
        endereco: "Rua do Cliente, 10",
        telefone: "1133331212",
        email: "alpha@teste.local",
        clienteId: clienteBId,
      },
    }),
  ];
  for (const res of recusas) {
    assert.equal(res.status, 400);
    assert.equal(res.json.mensagem, "Cliente não muda neste cadastro.");
  }
});

test("gestao/usuarios cria gestor, inativar usa token HTTP e senha-temporaria audita autor e cliente", async () => {
  // Admin cria gestor no cliente escolhido com senhaTemporaria de 16 caracteres
  const novoGestor = await pedir("/gestao/usuarios", {
    corpo: {
      perfil: "gestor",
      nome: "Gestor Criado",
      nascimento: "1985-03-02",
      cpf: gerarCpf(),
      sexo: "M",
      telefone: "11988887777",
      email: `gestor.criado.${randomUUID()}@teste.local`,
      clienteId: clienteAId,
    },
  });
  assert.equal(novoGestor.status, 201);
  assert.equal(novoGestor.json.senhaTemporaria.length, 16);
  assert.match(novoGestor.json.senhaTemporaria, new RegExp(`^[${ALFABETO}]+$`));

  // Gestor A emite senha temporária de paciente ativo do próprio cliente -> 200 + auditoria
  const senhaPac = await pedir(`/pacientes/${pacienteAId}/senha-temporaria`, {
    method: "POST",
    token: "tok-gestor-a",
  });
  assert.equal(senhaPac.status, 200);
  const audPac = await pool.query<{ autor_id: string; campo: string }>(
    `select autor_id, campo from auditoria
     where ficha = 'paciente' and ficha_id = $1 and campo = 'senha_temporaria'
     order by quando desc limit 1`,
    [pacienteAId],
  );
  assert.equal(audPac.rows[0]?.autor_id, gestorAUsuarioId);

  // Gestor A emite senha temporária de profissional em convite_pendente -> 200 + auditoria
  const senhaProf = await pedir(`/profissionais/${profissionalAId}/senha-temporaria`, {
    method: "POST",
    token: "tok-gestor-a",
  });
  assert.equal(senhaProf.status, 200);
  const audProf = await pool.query<{ autor_id: string; campo: string }>(
    `select autor_id, campo from auditoria
     where ficha = 'profissional' and ficha_id = $1 and campo = 'senha_temporaria'
     order by quando desc limit 1`,
    [profissionalAId],
  );
  assert.equal(audProf.rows[0]?.autor_id, gestorAUsuarioId);

  // Profissional fora de convite_pendente -> 409 'A senha já foi definida.' (não trocada!)
  await pool.query("update usuario set situacao = 'ativo' where id = $1", [profissionalAUsuarioId]);
  const senhaProfAtivo = await pedir(`/profissionais/${profissionalAId}/senha-temporaria`, {
    method: "POST",
    token: "tok-gestor-a",
  });
  assert.equal(senhaProfAtivo.status, 409);
  assert.equal(senhaProfAtivo.json.mensagem, "A senha já foi definida.");

  // Admin emite senha temporária para paciente do cliente B sem usuario_id -> usuario nasce em cliente B
  const pacSemUsuario = await pedir("/pacientes", {
    corpo: dadosPaciente({ clienteId: clienteBId, criarAcesso: false }),
  });
  assert.equal(pacSemUsuario.status, 201);
  const senhaSemUsr = await pedir(`/pacientes/${pacSemUsuario.json.id}/senha-temporaria`, {
    method: "POST",
  });
  assert.equal(senhaSemUsr.status, 200);
  const usrNovo = await pool.query<{ cliente_id: string }>(
    `select u.cliente_id from paciente p join usuario u on u.id = p.usuario_id where p.id = $1`,
    [pacSemUsuario.json.id],
  );
  assert.equal(usrNovo.rows[0]?.cliente_id, clienteBId);

  // inativar própria conta mantém frase original; inativar outro usuário do próprio cliente funciona via HTTP e repetição mantém 'Usuário já está inativo.'
  const autoInativar = await pedir(`/gestao/usuarios/${adminUsuarioId}/inativar`, {
    method: "POST",
    corpo: { motivo: "Auto" },
  });
  assert.equal(autoInativar.status, 409);
  assert.equal(autoInativar.json.mensagem, "Não é possível inativar a própria conta.");

  const pacParaInativar = await pedir("/pacientes", {
    token: "tok-gestor-a",
    corpo: dadosPaciente({ criarAcesso: true }),
  });
  assert.equal(pacParaInativar.status, 201);
  const usrPacInativar = (
    await pool.query<{ usuario_id: string }>("select usuario_id from paciente where id = $1", [
      pacParaInativar.json.id,
    ])
  ).rows[0]!.usuario_id;
  const inativarOk = await pedir(`/gestao/usuarios/${usrPacInativar}/inativar`, {
    method: "POST",
    token: "tok-gestor-a",
    corpo: { motivo: "Encerramento" },
  });
  assert.equal(inativarOk.status, 201);
  const jaInativo = await pedir(`/gestao/usuarios/${usrPacInativar}/inativar`, {
    method: "POST",
    token: "tok-gestor-a",
    corpo: { motivo: "Segunda vez" },
  });
  assert.equal(jaInativo.status, 409);
  assert.equal(jaInativo.json.mensagem, "Usuário já está inativo.");
});

test("conflitoDoGestor via HTTP loga sem PII, serviço direto preserva frase e 23505 concorrente vira 409", async () => {
  logsWarn.length = 0;

  // 1) CPF duplicado do cliente B visto pelo gestor A via HTTP
  const confCpf = await pedir("/pacientes", {
    token: "tok-gestor-a",
    corpo: dadosPaciente({ cpf: pacienteBCpf }),
  });
  assert.equal(confCpf.status, 409);
  assert.equal(confCpf.json.mensagem, "Cadastro já existe.");
  assert.ok(logsWarn.length >= 1);
  const ultimoLog = logsWarn.at(-1)!;
  const parsed = JSON.parse(ultimoLog);
  assert.equal(parsed.usuarioId, gestorAUsuarioId);
  assert.equal(parsed.clienteId, clienteAId);
  assert.equal(parsed.metodo, "POST");
  assert.equal(parsed.caminho, "/pacientes");
  assert.equal(ultimoLog.includes(pacienteBCpf), false);
  assert.equal(ultimoLog.includes(pacienteBEmail), false);
  assert.equal(ultimoLog.includes(pacienteBNome), false);

  // 2) E-mail que já possui usuário vinculado
  const confEmailUsr = await pedir("/pacientes", {
    token: "tok-gestor-a",
    corpo: dadosPaciente({ email: "gestor.b@teste.local", criarAcesso: true }),
  });
  assert.equal(confEmailUsr.status, 409);
  assert.equal(confEmailUsr.json.mensagem, "Cadastro já existe.");

  // 3) 409 vindo de criarUsuario da autenticação
  const emailAuth409 = `auth409.${randomUUID()}@teste.local`;
  criarUsuarioOverride = async () => {
    throw new ErroHttpCompilado(409, "E-mail já cadastrado.");
  };
  try {
    const confAuth = await pedir("/pacientes", {
      token: "tok-gestor-a",
      corpo: dadosPaciente({ email: emailAuth409, criarAcesso: true }),
    });
    assert.equal(confAuth.status, 409);
    assert.equal(confAuth.json.mensagem, "Cadastro já existe.");
  } finally {
    criarUsuarioOverride = null;
  }

  // 4) E-mail de unidade e profissional de B vistos pelo gestor A
  const confUnidade = await pedir("/unidades", {
    method: "POST",
    token: "tok-gestor-a",
    multipart: {
      nome: "UBS Conflito",
      endereco: "Rua 1",
      telefone: "1133339000",
      email: unidadeBEmail,
      horarioDeFuncionamento: "8h às 17h",
    },
  });
  assert.equal(confUnidade.status, 409);
  assert.equal(confUnidade.json.mensagem, "Cadastro já existe.");
  assert.equal(logsWarn.at(-1)!.includes(unidadeBEmail), false);

  const confProf = await pedir("/profissionais", {
    token: "tok-gestor-a",
    corpo: dadosProfissional({ email: profissionalBEmail }),
  });
  assert.equal(confProf.status, 409);
  assert.equal(confProf.json.mensagem, "Cadastro já existe.");
  assert.equal(logsWarn.at(-1)!.includes(profissionalBEmail), false);

  // 5) Chamada direta do serviço (sem controller) conserva frase original e não gera log conflito_gestor
  const svcMod = await import(
    pathToFileURL(path.join(saidaCompilada, "pacientes/paciente.service.js")).href
  );
  const criarPacienteSvc = svcMod.criarPaciente ?? svcMod.default?.criarPaciente;
  const carregarEsquemas =
    svcMod.carregarEsquemasPaciente ?? svcMod.default?.carregarEsquemasPaciente;
  const esquemas = await carregarEsquemas(path.join(saidaCompilada, "pacientes"));
  const warnsAntesDireto = logsWarn.length;
  await assert.rejects(
    () =>
      criarPacienteSvc(
        {
          autorizacao: "Bearer tok-gestor-a",
          corpo: dadosPaciente({ cpf: pacienteBCpf }),
        },
        { pool, portas },
        esquemas,
      ),
    (erro: unknown) => {
      assert.equal((erro as { status?: number }).status, 409);
      assert.equal((erro as Error).message, "Já existe paciente com este CPF.");
      return true;
    },
  );
  assert.equal(logsWarn.length, warnsAntesDireto);

  // 6) Dois POST /pacientes simultâneos com mesmo CPF (emails e CNS distintos) -> um 201 e um 409, nunca 503
  const cpfCorrida = gerarCpf(99901);
  const [r1, r2] = await Promise.all([
    pedir("/pacientes", {
      corpo: dadosPaciente({
        cpf: cpfCorrida,
        email: `corrida1.${randomUUID()}@teste.local`,
        clienteId: clienteAId,
        criarAcesso: false,
      }),
    }),
    pedir("/pacientes", {
      corpo: dadosPaciente({
        cpf: cpfCorrida,
        email: `corrida2.${randomUUID()}@teste.local`,
        clienteId: clienteAId,
        criarAcesso: false,
      }),
    }),
  ]);
  assert.deepEqual([r1.status, r2.status].sort((a, b) => a - b), [201, 409]);
});

test("PATCH /pacientes/:id/situacao: idempotência, proteção do admin, trava for update e auditoria de usuário", async () => {
  // 1) Admin inativa usuário via /gestao/usuarios/:id/inativar; gestor de B reativa ficha -> ficha ativa, usuário continua bloqueado
  const p1 = await pedir("/pacientes", {
    corpo: dadosPaciente({ clienteId: clienteBId, criarAcesso: true }),
  });
  assert.equal(p1.status, 201);
  const u1 = (
    await pool.query<{ usuario_id: string }>("select usuario_id from paciente where id = $1", [
      p1.json.id,
    ])
  ).rows[0]!.usuario_id;
  assert.equal(
    (
      await pedir(`/gestao/usuarios/${u1}/inativar`, {
        method: "POST",
        corpo: { motivo: "Admin bloqueou usuario" },
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await pedir(`/pacientes/${p1.json.id}/situacao`, {
        method: "PATCH",
        token: "tok-gestor-b",
        corpo: { situacao: "inativo", motivo: "Gestor inativou" },
      })
    ).status,
    200,
  );
  const reativou1 = await pedir(`/pacientes/${p1.json.id}/situacao`, {
    method: "PATCH",
    token: "tok-gestor-b",
    corpo: { situacao: "ativo" },
  });
  assert.equal(reativou1.status, 200);
  const estado1 = await pool.query<{
    p_sit: string;
    u_sit: string;
    u_por: string | null;
  }>(
    `select p.situacao as p_sit, u.situacao as u_sit, u.inativado_por as u_por
     from paciente p join usuario u on u.id = p.usuario_id where p.id = $1`,
    [p1.json.id],
  );
  assert.equal(estado1.rows[0]?.p_sit, "ativo");
  assert.equal(estado1.rows[0]?.u_sit, "bloqueado");
  assert.equal(estado1.rows[0]?.u_por, adminUsuarioId);

  // 2) Admin inativa paciente; gestor manda inativo (idempotente), depois ativo (403); admin reativa
  const p2 = await pedir("/pacientes", {
    corpo: dadosPaciente({ clienteId: clienteBId, criarAcesso: true }),
  });
  assert.equal(p2.status, 201);
  assert.equal(
    (
      await pedir(`/pacientes/${p2.json.id}/situacao`, {
        method: "PATCH",
        corpo: { situacao: "inativo", motivo: "Motivo do admin" },
      })
    ).status,
    200,
  );
  const antesIdemp = (
    await pool.query<{
      inativado_por: string;
      motivo_inativacao: string;
      inativado_em: Date;
    }>(
      "select inativado_por, motivo_inativacao, inativado_em from paciente where id = $1",
      [p2.json.id],
    )
  ).rows[0]!;

  const idempGestor = await pedir(`/pacientes/${p2.json.id}/situacao`, {
    method: "PATCH",
    token: "tok-gestor-b",
    corpo: { situacao: "inativo", motivo: "Tentativa gestor" },
  });
  assert.equal(idempGestor.status, 200);
  const depoisIdemp = (
    await pool.query<{
      inativado_por: string;
      motivo_inativacao: string;
      inativado_em: Date;
    }>(
      "select inativado_por, motivo_inativacao, inativado_em from paciente where id = $1",
      [p2.json.id],
    )
  ).rows[0]!;
  assert.equal(depoisIdemp.inativado_por, adminUsuarioId);
  assert.equal(depoisIdemp.motivo_inativacao, antesIdemp.motivo_inativacao);
  assert.equal(depoisIdemp.inativado_em.getTime(), antesIdemp.inativado_em.getTime());

  const gestorTentaAtivar = await pedir(`/pacientes/${p2.json.id}/situacao`, {
    method: "PATCH",
    token: "tok-gestor-b",
    corpo: { situacao: "ativo" },
  });
  assert.equal(gestorTentaAtivar.status, 403);
  assert.equal(gestorTentaAtivar.json.mensagem, "Só o administrador reativa este paciente.");

  const adminReativa = await pedir(`/pacientes/${p2.json.id}/situacao`, {
    method: "PATCH",
    corpo: { situacao: "ativo" },
  });
  assert.equal(adminReativa.status, 200);
  const estado2 = await pool.query<{ p_sit: string; u_sit: string }>(
    `select p.situacao as p_sit, u.situacao as u_sit
     from paciente p join usuario u on u.id = p.usuario_id where p.id = $1`,
    [p2.json.id],
  );
  assert.equal(estado2.rows[0]?.p_sit, "ativo");
  assert.equal(estado2.rows[0]?.u_sit, "ativo");

  // 3) Concorrência: segunda conexão trava usuario com FOR UPDATE enquanto gestor reativa ficha
  const p3 = await pedir("/pacientes", {
    corpo: dadosPaciente({ clienteId: clienteBId, criarAcesso: true }),
  });
  assert.equal(p3.status, 201);
  const u3 = (
    await pool.query<{ usuario_id: string }>("select usuario_id from paciente where id = $1", [
      p3.json.id,
    ])
  ).rows[0]!.usuario_id;
  assert.equal(
    (
      await pedir(`/pacientes/${p3.json.id}/situacao`, {
        method: "PATCH",
        token: "tok-gestor-b",
        corpo: { situacao: "inativo", motivo: "Inativado pelo gestor" },
      })
    ).status,
    200,
  );

  const conn2 = await pool.connect();
  let respondeuAntesDoCommit = false;
  try {
    await conn2.query("begin");
    await conn2.query("select id from usuario where id = $1 for update", [u3]);

    const patchConcorrente = pedir(`/pacientes/${p3.json.id}/situacao`, {
      method: "PATCH",
      token: "tok-gestor-b",
      corpo: { situacao: "ativo" },
    }).then((res) => {
      respondeuAntesDoCommit = true;
      return res;
    });

    await new Promise((r) => setTimeout(r, 120));
    assert.equal(respondeuAntesDoCommit, false);

    await conn2.query(
      `update usuario
       set situacao = 'bloqueado',
           inativado_por = $1,
           inativado_em = now(),
           motivo_inativacao = 'Admin concorrente'
       where id = $2`,
      [adminUsuarioId, u3],
    );
    await conn2.query("commit");

    const resConcorrente = await patchConcorrente;
    assert.equal(resConcorrente.status, 200);
  } finally {
    conn2.release();
  }
  const estado3 = await pool.query<{
    p_sit: string;
    u_sit: string;
    u_por: string | null;
  }>(
    `select p.situacao as p_sit, u.situacao as u_sit, u.inativado_por as u_por
     from paciente p join usuario u on u.id = p.usuario_id where p.id = $1`,
    [p3.json.id],
  );
  assert.equal(estado3.rows[0]?.p_sit, "ativo");
  assert.equal(estado3.rows[0]?.u_sit, "bloqueado");
  assert.equal(estado3.rows[0]?.u_por, adminUsuarioId);

  // 4) Gestor inativa e reativa paciente cujo usuário foi bloqueado só pela ficha -> usuário volta a ativo
  const p4 = await pedir("/pacientes", {
    corpo: dadosPaciente({ clienteId: clienteBId, criarAcesso: true }),
  });
  assert.equal(p4.status, 201);
  assert.equal(
    (
      await pedir(`/pacientes/${p4.json.id}/situacao`, {
        method: "PATCH",
        token: "tok-gestor-b",
        corpo: { situacao: "inativo", motivo: "Gestor 4" },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await pedir(`/pacientes/${p4.json.id}/situacao`, {
        method: "PATCH",
        token: "tok-gestor-b",
        corpo: { situacao: "ativo" },
      })
    ).status,
    200,
  );
  const estado4 = await pool.query<{ p_sit: string; u_sit: string }>(
    `select p.situacao as p_sit, u.situacao as u_sit
     from paciente p join usuario u on u.id = p.usuario_id where p.id = $1`,
    [p4.json.id],
  );
  assert.equal(estado4.rows[0]?.p_sit, "ativo");
  assert.equal(estado4.rows[0]?.u_sit, "ativo");

  // 5) Admin reativa usuário de ficha que já estava ativo -> auditoria ficha = 'usuario'
  const p5 = await pedir("/pacientes", {
    corpo: dadosPaciente({ clienteId: clienteBId, criarAcesso: true }),
  });
  assert.equal(p5.status, 201);
  const u5 = (
    await pool.query<{ usuario_id: string }>("select usuario_id from paciente where id = $1", [
      p5.json.id,
    ])
  ).rows[0]!.usuario_id;
  assert.equal(
    (
      await pedir(`/gestao/usuarios/${u5}/inativar`, {
        method: "POST",
        corpo: { motivo: "Só usuario" },
      })
    ).status,
    201,
  );
  const reativou5 = await pedir(`/pacientes/${p5.json.id}/situacao`, {
    method: "PATCH",
    corpo: { situacao: "ativo" },
  });
  assert.equal(reativou5.status, 200);
  const audUsr5 = await pool.query<{ acao: string; campo: string }>(
    `select acao, campo from auditoria
     where ficha = 'usuario' and ficha_id = $1 and acao = 'ativar' and campo = 'situacao'`,
    [u5],
  );
  assert.equal(audUsr5.rows.length, 1);
});

test("auth, validar, PUT /gestao/senha, senha_repetida em sessao/recuperacao e pergunta de gestor", async () => {
  // 1) Papel gestao com perfil gestor -> 403; gestao_unidade com perfil admin -> 403
  contasOverride.set("conta-gestor-a", {
    email: "gestor.a@teste.local",
    nome: "Gestor Alpha",
    papeis: ["gestao"],
    senhaTemporaria: false,
  });
  assert.equal((await pedir("/clientes", { token: "tok-gestor-a" })).status, 403);
  contasOverride.delete("conta-gestor-a");

  contasOverride.set("conta-admin", {
    email: "admin.iso@teste.local",
    nome: "Admin Iso",
    papeis: ["gestao_unidade"],
    senhaTemporaria: false,
  });
  assert.equal((await pedir("/clientes", { token: "tok-admin" })).status, 403);
  contasOverride.delete("conta-admin");

  // 2) Gestor convite_pendente -> 403 em /gestao/usuarios
  const subConvite = "conta-gestor-convite";
  tokens.set("tok-gestor-convite", {
    sub: subConvite,
    email: "convite.gestor@teste.local",
    name: "Gestor Convite",
    papeis: ["gestao_unidade"],
  });
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, 'convite.gestor@teste.local', 'Gestor Convite', 'gestor', 'convite_pendente', 'gestor', $3)`,
    [randomUUID(), subConvite, clienteAId],
  );
  const resConvite = await pedir("/gestao/usuarios", { token: "tok-gestor-convite" });
  assert.equal(resConvite.status, 403);
  assert.equal(resConvite.json.mensagem, "Esta conta está inativa.");

  // 3) GET /clientes com gestao_unidade sem linha local -> 401 sem criar usuário
  const subSemLinha = "conta-gestor-sem-linha";
  tokens.set("tok-sem-linha", {
    sub: subSemLinha,
    email: "semlinha@teste.local",
    name: "Sem Linha",
    papeis: ["gestao_unidade"],
  });
  const resSemLinha = await pedir("/clientes", { token: "tok-sem-linha" });
  assert.equal(resSemLinha.status, 401);
  assert.equal(resSemLinha.json.mensagem, "Sessão inválida.");
  const existeSemLinha = await pool.query("select id from usuario where conta_id = $1", [
    subSemLinha,
  ]);
  assert.equal(existeSemLinha.rows.length, 0);

  // 4) Gestor com UPDATE_PASSWORD -> 403 em GET /clientes; PUT /gestao/senha 400 senha_repetida e 200 sucesso + auditoria
  contasOverride.set("conta-gestor-a", {
    email: "gestor.a@teste.local",
    nome: "Gestor Alpha",
    papeis: ["gestao_unidade"],
    senhaTemporaria: true,
  });
  const bloqueadoTemp = await pedir("/clientes", { token: "tok-gestor-a" });
  assert.equal(bloqueadoTemp.status, 403);
  assert.equal(bloqueadoTemp.json.mensagem, "Troque a senha para entrar.");

  definirSenhaOverride = async (_sub, senha) => {
    if (senha === "SenhaTemp123!") {
      throw new ErroHttpCompilado(400, "A senha nova precisa ser diferente da temporária.");
    }
    contasOverride.set("conta-gestor-a", {
      email: "gestor.a@teste.local",
      nome: "Gestor Alpha",
      papeis: ["gestao_unidade"],
      senhaTemporaria: false,
    });
  };
  try {
    const repetida = await pedir("/gestao/senha", {
      method: "PUT",
      token: "tok-gestor-a",
      corpo: { senhaNova: "SenhaTemp123!" },
    });
    assert.equal(repetida.status, 400);
    assert.equal(repetida.json.mensagem, "A senha nova precisa ser diferente da temporária.");
    assert.equal(contasOverride.get("conta-gestor-a")?.senhaTemporaria, true);

    const trocou = await pedir("/gestao/senha", {
      method: "PUT",
      token: "tok-gestor-a",
      corpo: { senhaNova: "NovaSenhaDefinitiva99!" },
    });
    assert.equal(trocou.status, 200);
    const audTroca = await pool.query(
      `select id from auditoria
       where ficha = 'usuario' and ficha_id = $1 and acao = 'trocar-senha'`,
      [gestorAUsuarioId],
    );
    assert.ok(audTroca.rows.length >= 1);

    // Sem UPDATE_PASSWORD -> 403 A senha desta conta já foi trocada.
    const jaTrocada = await pedir("/gestao/senha", {
      method: "PUT",
      token: "tok-gestor-a",
      corpo: { senhaNova: "OutraSenhaQualquer99!" },
    });
    assert.equal(jaTrocada.status, 403);
    assert.equal(jaTrocada.json.mensagem, "A senha desta conta já foi trocada.");
  } finally {
    definirSenhaOverride = null;
    contasOverride.delete("conta-gestor-a");
  }

  // 5) Falha de auditoria em PUT /gestao/senha continua 200 e loga conta_id
  logsError.length = 0;
  contasOverride.set("conta-gestor-b", {
    email: "gestor.b@teste.local",
    nome: "Gestor Beta",
    papeis: ["gestao_unidade"],
    senhaTemporaria: true,
  });
  await pool.query(`
    create or replace function falhar_auditoria_trocar_senha() returns trigger as $$
    begin
      if NEW.acao = 'trocar-senha' then
        raise exception 'falha simulada auditoria';
      end if;
      return NEW;
    end;
    $$ language plpgsql;
    create trigger trg_falhar_trocar_senha
      before insert on auditoria
      for each row execute function falhar_auditoria_trocar_senha();
  `);
  try {
    const resAudFalha = await pedir("/gestao/senha", {
      method: "PUT",
      token: "tok-gestor-b",
      corpo: { senhaNova: "SenhaBetaDefinitiva99!" },
    });
    assert.equal(resAudFalha.status, 200);
    assert.ok(logsError.some((linha) => linha.includes("conta-gestor-b")));
  } finally {
    await pool.query(`
      drop trigger if exists trg_falhar_trocar_senha on auditoria;
      drop function if exists falhar_auditoria_trocar_senha();
    `);
    contasOverride.delete("conta-gestor-b");
  }

  // 6) POST /v1/auth/validar: paciente e profissional 200; gestor usa lerUsuario (ignora papel do token)
  const contaPacA = (
    await pool.query<{ conta_id: string }>("select conta_id from usuario where id = $1", [
      pacienteAUsuarioId,
    ])
  ).rows[0]!.conta_id;
  tokens.set("tok-pac-a", {
    sub: contaPacA,
    email: "pac.val@teste.local",
    name: "Maria Alpha",
    papeis: ["cidadao"],
  });
  const valPac = await pedir("/v1/auth/validar", { method: "POST", token: "tok-pac-a" });
  assert.equal(valPac.status, 200);
  assert.equal(valPac.json.perfil, "paciente");
  assert.equal(valPac.json.clienteId, null);

  const contaProfA = (
    await pool.query<{ conta_id: string }>("select conta_id from usuario where id = $1", [
      profissionalAUsuarioId,
    ])
  ).rows[0]!.conta_id;
  tokens.set("tok-prof-a", {
    sub: contaProfA,
    email: "prof.val@teste.local",
    name: "Dra. Helena Alpha",
    papeis: ["medicina"],
  });
  const valProf = await pedir("/v1/auth/validar", { method: "POST", token: "tok-prof-a" });
  assert.equal(valProf.status, 200);
  assert.equal(valProf.json.perfil, "profissional");

  // Token traz papel gestao, mas lerUsuario devolve gestao_unidade -> 200
  tokens.set("tok-gestor-token-trocado", {
    sub: "conta-gestor-a",
    email: "gestor.a@teste.local",
    name: "Gestor Alpha",
    papeis: ["gestao"],
  });
  contasOverride.set("conta-gestor-a", {
    email: "gestor.a@teste.local",
    nome: "Gestor Alpha",
    papeis: ["gestao_unidade"],
    senhaTemporaria: false,
  });
  const valGestorOk = await pedir("/v1/auth/validar", {
    method: "POST",
    token: "tok-gestor-token-trocado",
  });
  assert.equal(valGestorOk.status, 200);
  assert.equal(valGestorOk.json.perfil, "gestor");
  assert.equal(valGestorOk.json.clienteId, clienteAId);
  assert.equal(valGestorOk.json.clienteNome, "Cliente Alpha");

  // Token traz gestao_unidade, mas lerUsuario devolve gestao -> 403
  contasOverride.set("conta-gestor-a", {
    email: "gestor.a@teste.local",
    nome: "Gestor Alpha",
    papeis: ["gestao"],
    senhaTemporaria: false,
  });
  const valGestor403 = await pedir("/v1/auth/validar", {
    method: "POST",
    token: "tok-gestor-a",
  });
  assert.equal(valGestor403.status, 403);
  contasOverride.delete("conta-gestor-a");

  // 7) POST /v1/senha/pergunta com e-mail de gestor -> 404 E-mail não encontrado.
  const perguntaGestor = await pedir("/v1/senha/pergunta", {
    method: "POST",
    token: null,
    corpo: { email: "gestor.a@teste.local" },
  });
  assert.equal(perguntaGestor.status, 404);
  assert.equal(perguntaGestor.json.mensagem, "E-mail não encontrado.");

  // 8) PUT /v1/sessao/senha com senha_repetida -> 400 (não 503)
  const emailPacA = (
    await pool.query<{ email: string }>("select email from usuario where id = $1", [
      pacienteAUsuarioId,
    ])
  ).rows[0]!.email;
  const sessaoPac = await pedir("/v1/sessao", {
    method: "POST",
    token: null,
    corpo: { email: emailPacA, senha: "qualquer-senha-stub" },
  });
  assert.equal(sessaoPac.status, 200);
  const setCookie = sessaoPac.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0]!;
  assert.ok(cookie.startsWith("todasaude_sessao="));
  try {
    const sessaoRepetida = await pedir("/v1/sessao/senha", {
      method: "PUT",
      token: null,
      cookie,
      corpo: { senhaNova: "SenhaTemp123!" },
    });
    assert.equal(sessaoRepetida.status, 400);
    assert.equal(sessaoRepetida.json.mensagem, "A senha nova precisa ser diferente da temporária.");
  } finally {
    await pedir("/v1/sessao", { method: "DELETE", token: null, cookie });
  }

  // 9) POST /v1/senha/redefinir com senha_repetida -> 400 e desafio continua utilizável
  const perguntaPac = await pedir("/v1/senha/pergunta", {
    method: "POST",
    token: null,
    corpo: { email: emailPacA },
  });
  assert.equal(perguntaPac.status, 200);
  const dadosPacARow = (
    await pool.query<{ nascimento: string; cpf: string; telefone: string }>(
      "select to_char(nascimento, 'YYYY-MM-DD') as nascimento, cpf, telefone from paciente where id = $1",
      [pacienteAId],
    )
  ).rows[0]!;
  const mapaResposta: Record<string, string> = {
    nascimento: dadosPacARow.nascimento,
    cpf: dadosPacARow.cpf,
    telefone: dadosPacARow.telefone,
  };
  const chavePergunta = perguntaPac.json.pergunta.chave as string;
  const respDesafio = await pedir("/v1/senha/responder", {
    method: "POST",
    token: null,
    corpo: { desafio: perguntaPac.json.desafio, resposta: mapaResposta[chavePergunta] },
  });
  assert.equal(respDesafio.status, 200);

  const redefRepetida = await pedir("/v1/senha/redefinir", {
    method: "POST",
    token: null,
    corpo: { desafio: perguntaPac.json.desafio, senhaNova: "SenhaTemp123!" },
  });
  assert.equal(redefRepetida.status, 400);
  assert.equal(redefRepetida.json.mensagem, "A senha nova precisa ser diferente da temporária.");

  const redefValida = await pedir("/v1/senha/redefinir", {
    method: "POST",
    token: null,
    corpo: { desafio: perguntaPac.json.desafio, senhaNova: "NovaSenhaRecuperacao99!" },
  });
  assert.equal(redefValida.status, 200);
});

test("logs de conta externa órfã e conta externa sem usuário local não vazam e-mail", async () => {
  const errosConsole: string[] = [];
  const originalConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    errosConsole.push(args.map(String).join(" "));
  };

  try {
    // 1) Conta externa órfã (apagarUsuario falha depois de criarUsuario)
    const emailOrfao = `orfao.${randomUUID()}@teste.local`;
    const contaOrfaId = `conta-orfa-${randomUUID()}`;
    criarUsuarioOverride = async () => ({ id: contaOrfaId });
    apagarUsuarioOverride = async () => {
      throw new Error("falha ao apagar");
    };
    await pool.query(`
      create or replace function falhar_insert_paciente_orfao() returns trigger as $$
      begin
        if NEW.email = '${emailOrfao}' then
          raise exception 'falha simulada paciente';
        end if;
        return NEW;
      end;
      $$ language plpgsql;
      create trigger trg_falhar_paciente_orfao
        before insert on paciente
        for each row execute function falhar_insert_paciente_orfao();
    `);
    try {
      const resOrfao = await pedir("/pacientes", {
        corpo: dadosPaciente({ email: emailOrfao, clienteId: clienteAId, criarAcesso: true }),
      });
      assert.equal(resOrfao.status, 503);
      assert.ok(
        errosConsole.some(
          (linha) =>
            linha.includes("Conta externa órfã:") &&
            linha.includes(contaOrfaId) &&
            !linha.includes(emailOrfao),
        ),
      );
    } finally {
      criarUsuarioOverride = null;
      apagarUsuarioOverride = null;
      await pool.query(`
        drop trigger if exists trg_falhar_paciente_orfao on paciente;
        drop function if exists falhar_insert_paciente_orfao();
      `);
    }

    // 2) Conta externa sem usuário local (criarUsuario 409 sem usuario local com aquele e-mail)
    errosConsole.length = 0;
    const emailSemLocal = `semlocal.${randomUUID()}@teste.local`;
    criarUsuarioOverride = async () => {
      throw new ErroHttpCompilado(409, "E-mail já cadastrado.");
    };
    try {
      const resSemLocal = await pedir("/pacientes", {
        corpo: dadosPaciente({ email: emailSemLocal, clienteId: clienteAId, criarAcesso: true }),
      });
      assert.equal(resSemLocal.status, 409);
      assert.ok(
        errosConsole.some(
          (linha) =>
            linha.includes("Conta externa sem usuário local.") && !linha.includes(emailSemLocal),
        ),
      );
    } finally {
      criarUsuarioOverride = null;
    }
  } finally {
    console.error = originalConsoleError;
  }
});

test("varredura de rotas em app.module.ts cobre todos os controllers registrados", () => {
  const EXCECOES = new Set([
    "GET /health",
    "GET /cbos",
    "GET /cbos/:codigo",
    "GET /eu",
    "GET /v1/eu/cadastro",
    "POST /v1/sessao",
    "DELETE /v1/sessao",
    "PUT /v1/sessao/senha",
    "POST /v1/senha/pergunta",
    "POST /v1/senha/responder",
    "POST /v1/senha/redefinir",
    "POST /v1/auth/validar",
    "PUT /atendimento/senha",
    "GET /agendamentos/medicos",
    "GET /agendamentos/slots",
    "POST /agendamentos/lote",
    "POST /agendamentos/atribuir-medico",
    "DELETE /agendamentos/slots/:id/medico",
    "PATCH /agendamentos/slots/:id/paciente",
  ]);

  const ROTAS_PERCORRIDAS = new Set([
    "PUT /gestao/senha",
    "GET /clientes",
    "POST /clientes",
    "GET /clientes/:id",
    "PATCH /clientes/:id",
    "GET /clientes/:id/foto",
    "GET /unidades",
    "POST /unidades",
    "GET /unidades/:id",
    "PATCH /unidades/:id",
    "GET /unidades/:id/foto",
    "GET /campanhas",
    "POST /campanhas",
    "GET /campanhas/:id/imagem",
    "GET /pacientes",
    "POST /pacientes",
    "GET /pacientes/:id",
    "PATCH /pacientes/:id",
    "PATCH /pacientes/:id/situacao",
    "POST /pacientes/:id/senha-temporaria",
    "PUT /pacientes/:id/convenio",
    "POST /pacientes/:id/foto",
    "DELETE /pacientes/:id/foto",
    "GET /pacientes/:id/foto",
    "GET /pacientes/:id/prontuario",
    "POST /pacientes/:id/prontuario/demo",
    "GET /profissionais",
    "POST /profissionais",
    "GET /profissionais/:id",
    "PATCH /profissionais/:id",
    "POST /profissionais/:id/foto",
    "DELETE /profissionais/:id/foto",
    "GET /profissionais/:id/foto",
    "POST /profissionais/:id/senha-temporaria",
    "POST /gestao/usuarios",
    "GET /gestao/usuarios",
    "POST /gestao/usuarios/:id/inativar",
  ]);

  const nomesMetodo: Record<number, string> = {
    [RequestMethod.GET]: "GET",
    [RequestMethod.POST]: "POST",
    [RequestMethod.PUT]: "PUT",
    [RequestMethod.DELETE]: "DELETE",
    [RequestMethod.PATCH]: "PATCH",
    [RequestMethod.ALL]: "ALL",
    [RequestMethod.OPTIONS]: "OPTIONS",
    [RequestMethod.HEAD]: "HEAD",
  };

  const encontradas = new Set<string>();
  const naoCobertas: string[] = [];

  for (const Ctrl of controllersRegistrados) {
    const prefixo = String(Reflect.getMetadata("path", Ctrl) ?? "").replace(/^\/+|\/+$/g, "");
    const proto = Ctrl.prototype as Record<string, unknown>;
    for (const chave of Object.getOwnPropertyNames(proto)) {
      if (chave === "constructor") continue;
      const fn = proto[chave];
      if (typeof fn !== "function") continue;
      const metodoNum = Reflect.getMetadata("method", fn) as number | undefined;
      const rotaBruta = Reflect.getMetadata("path", fn) as string | undefined;
      if (metodoNum === undefined || rotaBruta === undefined) continue;
      const metodo = nomesMetodo[metodoNum] ?? String(metodoNum);
      const parte = rotaBruta.replace(/^\/+|\/+$/g, "");
      const caminho = "/" + [prefixo, parte].filter(Boolean).join("/");
      const assinatura = `${metodo} ${caminho}`;
      encontradas.add(assinatura);

      const exigeCobertura =
        caminho.includes(":") ||
        metodo === "GET" ||
        metodo === "POST" ||
        metodo === "PATCH" ||
        metodo === "PUT" ||
        metodo === "DELETE";

      if (exigeCobertura && !ROTAS_PERCORRIDAS.has(assinatura) && !EXCECOES.has(assinatura)) {
        naoCobertas.push(assinatura);
      }
    }
  }

  assert.equal(
    naoCobertas.length,
    0,
    `Rotas sem cobertura nem exceção em app.module.ts: ${naoCobertas.join(", ")}`,
  );
  for (const rota of ROTAS_PERCORRIDAS) {
    assert.ok(encontradas.has(rota), `Rota listada como percorrida não existe: ${rota}`);
  }
});
