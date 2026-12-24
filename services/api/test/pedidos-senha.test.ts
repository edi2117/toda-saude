import "reflect-metadata";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { DynamicModule, INestApplication, LoggerService } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { Pool } from "pg";
import { portasDaAutenticacao } from "../src/auth/autenticacao.ts";
import { ErroHttp } from "../src/auth/erro.ts";
import type { IdentidadeToken, PortasAutenticacao } from "../src/auth/portas.ts";
import { migrar, registrada } from "../src/db/migrate.ts";
import { criarPool } from "../src/db/pool.ts";
import { lerTrustProxy, normalizarOrigem } from "../src/origem.ts";
import {
  MENSAGEM_DECIDIDO,
  MENSAGEM_DOCUMENTO,
  MENSAGEM_FECHAR_INCERTO,
  MENSAGEM_INCERTA,
  MENSAGEM_LIMITE,
  MENSAGEM_NAO_ENCONTRADO,
  MENSAGEM_PEDIDO,
  MENSAGEM_SEM_CONFERENCIA,
  MENSAGEM_SEM_EMAIL,
  pedirNovaSenha,
} from "../src/senha/pedidos.service.ts";
import { abrirBancoDescartavel } from "./banco-descartavel.ts";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const MIGRACAO = "011_pedido_senha.sql";

let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;
let pool: Pool;
let app: INestApplication;
let url = "";
let saidaCompilada = "";

const tokens = new Map<string, IdentidadeToken>();
const chamadas: { porta: string; argumentos: unknown[] }[] = [];
const logs: string[] = [];
let aoDefinirSenha: ((sub: string, senha: string) => Promise<void>) | null = null;
let aoLerAcoes: (() => Promise<string[]>) | null = null;

const portas: PortasAutenticacao = {
  async verificarToken(token) {
    return tokens.get(token) ?? null;
  },
  async lerUsuario(sub) {
    chamadas.push({ porta: "lerUsuario", argumentos: [sub] });
    const conta = [...tokens.values()].find((item) => item.sub === sub);
    if (!conta) throw new Error(`Conta sem token no teste: ${sub}`);
    return {
      email: conta.email,
      nome: conta.name,
      papeis: conta.papeis ?? [],
      senhaTemporaria: false,
    };
  },
  async criarUsuario(login) {
    chamadas.push({ porta: "criarUsuario", argumentos: [login] });
    return { id: `conta-${randomUUID()}` };
  },
  async apagarUsuario(id) {
    chamadas.push({ porta: "apagarUsuario", argumentos: [id] });
  },
  async atualizarLogin(login) {
    chamadas.push({ porta: "atualizarLogin", argumentos: [login] });
  },
  async definirSenhaTemporaria(sub, senha) {
    chamadas.push({ porta: "definirSenhaTemporaria", argumentos: [sub, senha] });
    await aoDefinirSenha?.(sub, senha);
  },
  async definirSenhaDefinitiva(sub, senha) {
    chamadas.push({ porta: "definirSenhaDefinitiva", argumentos: [sub, senha] });
  },
  async lerAcoesRequeridas(sub) {
    chamadas.push({ porta: "lerAcoesRequeridas", argumentos: [sub] });
    return (await aoLerAcoes?.()) ?? [];
  },
};

const anotar = (mensagem: unknown) => {
  logs.push(typeof mensagem === "string" ? mensagem : JSON.stringify(mensagem));
};
const loggerCaptura: LoggerService = {
  log: anotar,
  error: anotar,
  warn: anotar,
  debug: anotar,
  verbose: anotar,
  fatal: anotar,
};

type Lado = {
  clienteId: string;
  gestorId: string;
  gestorEmail: string;
  profissionalId: string;
  usuarioId: string;
  email: string;
};
let ladoA: Lado;
let ladoB: Lado;

let seqCpf = 0;
function gerarCpf(): string {
  seqCpf += 1;
  const digitos = [...String(300000000 + seqCpf)].map(Number);
  for (const peso of [10, 11]) {
    const soma = digitos.reduce((total, digito, i) => total + digito * (peso - i), 0);
    digitos.push(((soma * 10) % 11) % 10);
  }
  return digitos.join("");
}

async function pedir(
  caminho: string,
  opcoes: { method?: string; token?: string; corpo?: unknown; tipo?: string } = {},
) {
  const headers: Record<string, string> = {};
  if (opcoes.token) headers.authorization = `Bearer ${opcoes.token}`;
  if (opcoes.corpo !== undefined) headers["content-type"] = opcoes.tipo ?? "application/json";
  const resposta = await fetch(`${url}${caminho}`, {
    method: opcoes.method ?? (opcoes.corpo === undefined ? "GET" : "POST"),
    headers,
    body: typeof opcoes.corpo === "string" ? opcoes.corpo : JSON.stringify(opcoes.corpo),
  });
  const texto = await resposta.text();
  return {
    status: resposta.status,
    json: texto ? JSON.parse(texto) : null,
    headers: resposta.headers,
  };
}

async function criarUsuarioLocal(
  perfil: "admin" | "gestor" | "paciente",
  clienteId: string | null,
): Promise<{ id: string; contaId: string; email: string }> {
  const id = randomUUID();
  const contaId = `conta-${id}`;
  const email = `${perfil}.${id}@teste.local`;
  const tipo = { admin: "administrador", gestor: "gestor", paciente: "cidadao" }[perfil];
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, $4, $5, 'ativo', $6, $7)`,
    [id, contaId, email, `Pessoa ${perfil}`, tipo, perfil, clienteId],
  );
  return { id, contaId, email };
}

function dadosProfissional(email: string) {
  return {
    nome: "Profissional de Teste",
    email,
    cbo: "225130",
    numeroConselho: String(10000 + seqCpf),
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
  };
}

async function criarProfissional(
  clienteId: string,
  situacao: "ativo" | "convite_pendente" | "bloqueado" = "ativo",
): Promise<{ profissionalId: string; usuarioId: string; email: string }> {
  const email = `prof.${randomUUID()}@teste.local`;
  const criado = await pedir("/profissionais", {
    token: "tok-admin",
    corpo: { ...dadosProfissional(email), clienteId },
  });
  assert.equal(criado.status, 201, JSON.stringify(criado.json));
  const profissionalId = criado.json.id as string;
  const usuario = await pool.query<{ id: string }>(
    `update usuario set situacao = $2
     where id = (select usuario_id from profissional where id = $1) returning id`,
    [profissionalId, situacao],
  );
  return { profissionalId, usuarioId: usuario.rows[0]!.id, email };
}

async function criarLado(nome: string): Promise<Lado> {
  const formulario = new FormData();
  formulario.set("nome", `Cliente ${nome}`);
  formulario.set("tipo", "empresa");
  formulario.set("endereco", "Rua do Cliente, 10");
  formulario.set("telefone", "1133331212");
  formulario.set("email", `cliente.${nome}@teste.local`);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
  formulario.set("imagem", new Blob([jpeg], { type: "image/jpeg" }), "foto.jpg");
  const resposta = await fetch(`${url}/clientes`, {
    method: "POST",
    headers: { authorization: "Bearer tok-admin" },
    body: formulario,
  });
  assert.equal(resposta.status, 201);
  const { id: clienteId } = (await resposta.json()) as { id: string };

  const gestor = await criarUsuarioLocal("gestor", clienteId);
  tokens.set(`tok-gestor-${nome}`, {
    sub: gestor.contaId,
    email: gestor.email,
    name: "Pessoa gestor",
    papeis: ["gestao_unidade"],
  });
  const profissional = await criarProfissional(clienteId);
  return { clienteId, gestorId: gestor.id, gestorEmail: gestor.email, ...profissional };
}

before(async () => {
  banco = await abrirBancoDescartavel("todasaude_ps40_");
  pool = criarPool(banco.url);
  await migrar(pool, raiz);

  const servico = path.join(raiz, "services/api");
  saidaCompilada = path.join(servico, `.pedidos-senha-test-${process.pid}`);
  rmSync(saidaCompilada, { recursive: true, force: true });
  execFileSync(
    process.execPath,
    [
      path.join(servico, "node_modules/typescript/bin/tsc"),
      "-p",
      path.join(servico, "tsconfig.json"),
      "--outDir",
      saidaCompilada,
      "--incremental",
      "false",
    ],
    { cwd: raiz, stdio: "pipe" },
  );
  const { AppModule } = (await import(
    pathToFileURL(path.join(saidaCompilada, "app.module.js")).href
  )) as { AppModule: { register(opcoes: Record<string, unknown>): DynamicModule } };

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
  app = await NestFactory.create(
    AppModule.register({
      pool,
      portas,
      arquivos,
      arquivosUnidade: arquivos,
      arquivosProfissional: arquivos,
      arquivosPaciente: arquivos,
      arquivosCliente: arquivos,
    }),
    { logger: loggerCaptura },
  );
  await app.listen(0, "127.0.0.1");
  url = await app.getUrl();

  const admin = await criarUsuarioLocal("admin", null);
  tokens.set("tok-admin", {
    sub: admin.contaId,
    email: admin.email,
    name: "Pessoa admin",
    papeis: ["gestao"],
  });
  ladoA = await criarLado("a");
  ladoB = await criarLado("b");
});

after(async () => {
  app?.getHttpServer()?.closeAllConnections?.();
  await app?.close();
  await pool?.end();
  await banco?.apagar();
  if (saidaCompilada) rmSync(saidaCompilada, { recursive: true, force: true });
});

beforeEach(async () => {
  await pool.query("delete from tentativa_senha");
  await pool.query("delete from pedido_senha");
  chamadas.length = 0;
  logs.length = 0;
  aoDefinirSenha = null;
  aoLerAcoes = null;
});

function lerFonte(relativo: string): string {
  return readFileSync(path.join(raiz, "services/api", relativo), "utf8");
}

async function tabelas(): Promise<{ pedido: string | null; tentativa: string | null }> {
  const achadas = await pool.query(
    `select to_regclass('public.pedido_senha')::text as pedido,
            to_regclass('public.tentativa_senha')::text as tentativa`,
  );
  return achadas.rows[0];
}

test("migration: migrar duas vezes registra a 011 uma vez, e o down desfaz tudo", async () => {
  await migrar(pool, raiz);
  const linhas = await pool.query(
    "select count(*)::int as n from schema_migracao where nome = $1",
    [MIGRACAO],
  );
  assert.equal(linhas.rows[0].n, 1);
  assert.deepEqual(await tabelas(), { pedido: "pedido_senha", tentativa: "tentativa_senha" });

  await pool.query(lerFonte("db/011_pedido_senha.down.sql"));
  try {
    assert.deepEqual(await tabelas(), { pedido: null, tentativa: null });
    assert.equal(await registrada(pool, MIGRACAO), false);
  } finally {
    // Os outros testes do arquivo usam o mesmo banco.
    await migrar(pool, raiz);
  }
  assert.equal(await registrada(pool, MIGRACAO), true);
});

test("normalizarOrigem: IPv4 inteiro, IPv6 no prefixo /64 e o resto desconhecida", () => {
  const casos: [string | undefined, string][] = [
    ["10.0.0.1", "10.0.0.1"],
    ["::ffff:10.0.0.1", "10.0.0.1"],
    ["::FFFF:0a00:0001", "10.0.0.1"],
    ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"],
    ["2001:db8:1:2:ffff::1", "2001:db8:1:2::/64"],
    ["2001:0DB8:0001:0002::1", "2001:db8:1:2::/64"],
    ["fe80::1%eth0", "fe80:0:0:0::/64"],
    ["::1", "0:0:0:0::/64"],
    [undefined, "desconhecida"],
    ["", "desconhecida"],
    ["não é ip", "desconhecida"],
  ];
  for (const [ip, esperado] of casos) {
    assert.equal(normalizarOrigem(ip), esperado, String(ip));
  }
});

test("lerTrustProxy: só aceita inteiro maior ou igual a 0", () => {
  assert.equal(lerTrustProxy(undefined), 0);
  assert.equal(lerTrustProxy("0"), 0);
  assert.equal(lerTrustProxy("1"), 1);
  for (const invalido of ["", "true", "-1", "1.5"]) {
    assert.throws(
      () => lerTrustProxy(invalido),
      { message: "API_TRUST_PROXY deve ser um inteiro maior ou igual a 0." },
      invalido,
    );
  }
});

test("todo fetch da autenticação tem prazo, e a subida usa lerTrustProxy", () => {
  const autenticacao = lerFonte("src/auth/autenticacao.ts");
  const chamadas = autenticacao.match(/\bfetch\(/g)?.length ?? 0;
  assert.ok(chamadas > 0);
  assert.equal(autenticacao.match(/AbortSignal\.timeout\(/g)?.length, chamadas);
  assert.match(lerFonte("src/main.ts"), /lerTrustProxy\(process\.env\.API_TRUST_PROXY\)/);
});

for (const modo of ["sem resposta", "corpo parado"] as const) {
  test(`prazo estourado, ${modo}: 502, e verificarToken devolve null`, async (t) => {
    const servidor = createServer((_req, res) => {
      if (modo === "sem resposta") return;
      res.writeHead(200, { "content-type": "application/json" });
      res.write("{");
    });
    await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
    t.after(() => {
      servidor.closeAllConnections();
      servidor.close();
    });

    const prazoReal = AbortSignal.timeout.bind(AbortSignal);
    const prazos: number[] = [];
    t.mock.method(AbortSignal, "timeout", (ms: number) => {
      prazos.push(ms);
      return prazoReal(200);
    });
    const { port } = servidor.address() as AddressInfo;
    const portas = portasDaAutenticacao({
      AUTENTICACAO_URL: `http://127.0.0.1:${port}`,
      AUTENTICACAO_CHAVE: "teste",
    });
    const erro502 = (mensagem: string) => (erro: unknown) => {
      assert.ok(erro instanceof ErroHttp);
      assert.equal(erro.status, 502);
      assert.equal(erro.message, mensagem);
      return true;
    };

    await assert.rejects(portas.lerUsuario("x"), erro502("Não foi possível confirmar o login."));
    await assert.rejects(
      portas.definirSenhaTemporaria("x", "senha"),
      erro502("Não foi possível criar o login."),
    );
    assert.equal(await portas.verificarToken("x"), null);
    if (modo === "sem resposta") {
      await assert.rejects(
        portas.definirSenhaDefinitiva("x", "senha"),
        erro502("Não foi possível atualizar a senha."),
      );
    }
    assert.ok(prazos.every((ms) => ms === 10_000));
    assert.equal(prazos.length, modo === "sem resposta" ? 4 : 3);
  });
}

let seqIp = 0;
function outroIp(): string {
  seqIp += 1;
  return `10.40.0.${seqIp}`;
}

function esqueci(email: string, ip = outroIp(), minimoMs = 0) {
  return pedirNovaSenha({ corpo: { email }, ip }, { pool }, { minimoMs });
}

const erroHttp = (status: number, mensagem: string) => (erro: unknown) => {
  assert.ok(erro instanceof ErroHttp, String(erro));
  assert.deepEqual([erro.status, erro.message], [status, mensagem]);
  return true;
};

async function cronometrar<T>(acao: () => Promise<T>): Promise<{ valor: T; ms: number }> {
  const inicio = performance.now();
  const valor = await acao();
  return { valor, ms: performance.now() - inicio };
}

async function pedidos() {
  const linhas = await pool.query(
    `select usuario_id, situacao, vezes, primeira_origem, ultima_origem
     from pedido_senha order by aberto_em`,
  );
  return linhas.rows;
}

async function totalTentativas(): Promise<number> {
  const linhas = await pool.query("select count(*)::int as n from tentativa_senha");
  return linhas.rows[0].n;
}

async function inserirTentativas(origem: string, quantas: number, minutosAtras: number) {
  await pool.query(
    `insert into tentativa_senha (id, origem, quando)
     select gen_random_uuid(), $1, now() - make_interval(mins => $3)
     from generate_series(1, $2::int)`,
    [origem, quantas, minutosAtras],
  );
}

test("C1: profissional ativo abre um pedido, e repetir soma na mesma linha", async () => {
  const primeira = await cronometrar(() =>
    pedir("/senha/esqueci", { corpo: { email: ladoA.email } }),
  );
  assert.equal(primeira.valor.status, 202);
  assert.deepEqual(primeira.valor.json, { mensagem: MENSAGEM_PEDIDO });
  assert.ok(primeira.ms >= 500, `${primeira.ms} ms`);
  const [aberto, ...outros] = await pedidos();
  assert.equal(outros.length, 0);
  assert.deepEqual(aberto, {
    usuario_id: ladoA.usuarioId,
    situacao: "aberto",
    vezes: 1,
    primeira_origem: "127.0.0.1",
    ultima_origem: "127.0.0.1",
  });

  await esqueci(`  ${ladoA.email.toUpperCase()} `, "10.0.0.9");
  assert.deepEqual(await pedidos(), [{ ...aberto, vezes: 2, ultima_origem: "10.0.0.9" }]);
  assert.deepEqual(chamadas, []);
});

test("C1: quem não é profissional ativo recebe a mesma resposta e não abre pedido", async () => {
  const pendente = await criarProfissional(ladoA.clienteId, "convite_pendente");
  const bloqueado = await criarProfissional(ladoB.clienteId, "bloqueado");
  const paciente = await criarUsuarioLocal("paciente", ladoA.clienteId);
  const admin = tokens.get("tok-admin")!;
  chamadas.length = 0;
  const emails = {
    desconhecido: "ninguem@teste.local",
    pendente: pendente.email,
    bloqueado: bloqueado.email,
    paciente: paciente.email,
    gestor: ladoA.gestorEmail,
    admin: admin.email!,
  };
  for (const [quem, email] of Object.entries(emails)) {
    await pool.query("delete from tentativa_senha");
    const { valor, ms } = await cronometrar(() => pedir("/senha/esqueci", { corpo: { email } }));
    assert.equal(valor.status, 202, quem);
    assert.deepEqual(valor.json, { mensagem: MENSAGEM_PEDIDO }, quem);
    assert.ok(ms >= 500, `${quem}: ${ms} ms`);
  }
  assert.deepEqual(await pedidos(), []);
  assert.deepEqual(chamadas, []);
});

test("C1: sem e-mail é 400 e fora de JSON é 415, sem contar tentativa", async () => {
  for (const corpo of [{}, { email: "  " }, { email: 7 }, { email: "a".repeat(255) }]) {
    const resposta = await pedir("/senha/esqueci", { corpo });
    assert.equal(resposta.status, 400);
    assert.deepEqual(resposta.json, { mensagem: MENSAGEM_SEM_EMAIL });
  }
  const formulario = await pedir("/senha/esqueci", {
    corpo: new URLSearchParams({ email: ladoA.email }).toString(),
    tipo: "application/x-www-form-urlencoded",
  });
  assert.equal(formulario.status, 415);
  assert.deepEqual(formulario.json, { mensagem: "Envie JSON." });
  assert.equal(await totalTentativas(), 0);
  assert.deepEqual(await pedidos(), []);

  const comCharset = await pedir("/senha/esqueci", {
    corpo: { email: ladoA.email },
    tipo: "application/json; charset=utf-8",
  });
  assert.equal(comCharset.status, 202);
});

test("C1: cinco tentativas em 15 minutos bloqueiam a origem, e as antigas não contam", async () => {
  await inserirTentativas("127.0.0.1", 5, 14);
  const { valor, ms } = await cronometrar(() =>
    pedir("/senha/esqueci", { corpo: { email: ladoA.email } }),
  );
  assert.equal(valor.status, 429);
  assert.deepEqual(valor.json, { mensagem: MENSAGEM_LIMITE });
  assert.ok(ms >= 500, `${ms} ms`);
  assert.equal(await totalTentativas(), 5);
  assert.deepEqual(await pedidos(), []);
  assert.deepEqual(logs, [JSON.stringify({ evento: "limite_pedido_senha" })]);

  await esqueci(ladoA.email);
  assert.equal((await pedidos()).length, 1);

  await pool.query("update tentativa_senha set quando = now() - interval '16 minutes'");
  const liberada = await pedir("/senha/esqueci", { corpo: { email: ladoA.email } });
  assert.equal(liberada.status, 202);
});

test("C1: seis pedidos simultâneos da mesma origem não passam do limite", async () => {
  const ip = outroIp();
  const respostas = await Promise.allSettled(
    Array.from({ length: 6 }, () => esqueci(ladoA.email, ip)),
  );
  const aceitos = respostas.filter((item) => item.status === "fulfilled").length;
  assert.ok(aceitos >= 1 && aceitos <= 5, `${aceitos} aceitos`);
  for (const item of respostas) {
    if (item.status === "rejected") erroHttp(429, MENSAGEM_LIMITE)(item.reason);
  }
  assert.equal(await totalTentativas(), aceitos);
  assert.equal((await pedidos())[0].vezes, aceitos);
});

test("C1: pedido ou ficha travados pela gestão não atrasam nem mudam a resposta", async () => {
  await esqueci(ladoA.email);
  const antes = await pedidos();
  const outra = await pool.connect();
  const travas: [string, string, string][] = [
    ["pedido", "select 1 from pedido_senha where usuario_id = $1 for update", ladoA.usuarioId],
    ["ficha", "select 1 from usuario where id = $1 for update", ladoB.usuarioId],
  ];
  try {
    for (const [nome, sql, usuarioId] of travas) {
      logs.length = 0;
      await outra.query("begin");
      await outra.query(sql, [usuarioId]);
      const email = nome === "pedido" ? ladoA.email : ladoB.email;
      const { valor, ms } = await cronometrar(() => esqueci(email, outroIp(), 500));
      await outra.query("rollback");
      assert.deepEqual(valor, { mensagem: MENSAGEM_PEDIDO }, nome);
      assert.ok(ms >= 500 && ms < 1_500, `${nome}: ${ms} ms`);
      assert.deepEqual(await pedidos(), antes, nome);
      assert.deepEqual(logs, [JSON.stringify({ evento: "pedido_senha_nao_registrado", usuarioId })]);
    }
    assert.equal(await totalTentativas(), 3);
  } finally {
    await outra.query("rollback");
    outra.release();
  }
});

test("C1: com a trava da origem ocupada, responde 429 sem esperar por ela", async () => {
  const ip = outroIp();
  const outra = await pool.connect();
  try {
    await outra.query("begin");
    await outra.query("select pg_advisory_xact_lock(915040, hashtext($1))", [ip]);
    const { ms } = await cronometrar(() =>
      assert.rejects(esqueci(ladoA.email, ip, 500), erroHttp(429, MENSAGEM_LIMITE)),
    );
    assert.ok(ms >= 500 && ms < 1_500, `${ms} ms`);
  } finally {
    await outra.query("rollback");
    outra.release();
  }
  assert.equal(await totalTentativas(), 0);
});

test("C1: erro do banco também respeita o tempo mínimo", async () => {
  const poolQuebrado = {
    connect: async () => {
      throw new Error("banco fora");
    },
  } as unknown as Pool;
  const { ms } = await cronometrar(() =>
    assert.rejects(
      pedirNovaSenha({ corpo: { email: ladoA.email }, ip: outroIp() }, { pool: poolQuebrado }),
      { message: "banco fora" },
    ),
  );
  assert.ok(ms >= 500, `${ms} ms`);
});

test("C1: o pedido seguinte apaga origens de mais de 90 dias e tentativas de mais de um dia", async () => {
  await esqueci(ladoA.email, "10.0.0.1");
  await esqueci(ladoB.email, "10.0.0.2");
  const envelhecer = (usuarioId: string, dias: number) =>
    pool.query(
      `update pedido_senha set ultimo_pedido_em = now() - make_interval(days => $2)
       where usuario_id = $1`,
      [usuarioId, dias],
    );
  await envelhecer(ladoA.usuarioId, 91);
  await envelhecer(ladoB.usuarioId, 89);
  await pool.query("delete from tentativa_senha");
  await inserirTentativas("10.0.0.3", 2, 25 * 60);

  await esqueci("ninguem@teste.local");
  const origens = new Map(
    (await pedidos()).map((linha) => [
      linha.usuario_id,
      [linha.primeira_origem, linha.ultima_origem],
    ]),
  );
  assert.deepEqual(origens.get(ladoA.usuarioId), [null, null]);
  assert.deepEqual(origens.get(ladoB.usuarioId), ["10.0.0.2", "10.0.0.2"]);
  assert.equal(await totalTentativas(), 1);
});

type AcaoPedido = "aprovar" | "suspeito";

async function abrirPedido(lado: { usuarioId: string; email: string }): Promise<string> {
  await esqueci(lado.email);
  const linhas = await pool.query<{ id: string }>(
    "select id from pedido_senha where usuario_id = $1 and situacao in ('aberto', 'aprovado')",
    [lado.usuarioId],
  );
  return linhas.rows[0]!.id;
}

function decidir(id: string, acao: AcaoPedido, token = "tok-gestor-a", conferencia = "RG com foto") {
  return pedir(`/pedidos-senha/${id}/${acao}`, {
    method: "POST",
    token,
    corpo: acao === "aprovar" ? { conferencia } : undefined,
  });
}

async function listar(token = "tok-gestor-a") {
  const resposta = await pedir("/pedidos-senha", { token });
  assert.equal(resposta.status, 200, JSON.stringify(resposta.json));
  return resposta.json as { aguardando: number; pedidos: Record<string, unknown>[] };
}

async function linhaDoPedido(id: string) {
  const linhas = await pool.query("select * from pedido_senha where id = $1", [id]);
  return linhas.rows[0];
}

/** Só as linhas deste card, na ordem alfabética do campo. */
async function auditoriaDe(profissionalId: string) {
  const linhas = await pool.query(
    `select autor_id, campo, valor_anterior, valor_novo from auditoria
     where ficha = 'profissional' and ficha_id = $1 and campo like '%senha%'
     order by campo, valor_novo`,
    [profissionalId],
  );
  return linhas.rows;
}

const daPorta = (porta: string) => chamadas.filter((item) => item.porta === porta);

async function contaDe(usuarioId: string): Promise<string> {
  const linhas = await pool.query("select conta_id from usuario where id = $1", [usuarioId]);
  return linhas.rows[0].conta_id;
}

/** Para a porta no meio: `chegou` resolve quando ela é chamada, e `soltar` a deixa terminar. */
function pararPorta() {
  const chegou = Promise.withResolvers<void>();
  const solta = Promise.withResolvers<void>();
  aoDefinirSenha = async () => {
    chegou.resolve();
    await solta.promise;
  };
  return { chegou: chegou.promise, soltar: () => solta.resolve() };
}

/** Prova que a outra requisição chegou ao banco e está parada numa trava. */
async function esperarBloqueio(): Promise<void> {
  const limite = performance.now() + 5_000;
  while (performance.now() < limite) {
    const linhas = await pool.query(
      `select count(*)::int as n from pg_stat_activity
       where datname = current_database() and wait_event_type = 'Lock'`,
    );
    if (linhas.rows[0].n > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail("ninguém ficou esperando a trava");
}

test("C2: aprovar devolve a senha uma vez, fecha com autor e conferência e audita", async () => {
  const pessoa = await criarProfissional(ladoA.clienteId);
  const id = await abrirPedido(pessoa);
  assert.equal((await listar()).aguardando, 1);

  const resposta = await decidir(id, "aprovar", "tok-gestor-a", "  RG com foto  ");
  assert.equal(resposta.status, 200);
  assert.equal(resposta.headers.get("cache-control"), "no-store");
  assert.deepEqual(Object.keys(resposta.json), ["senhaTemporaria"]);
  const senha = resposta.json.senhaTemporaria as string;
  assert.match(senha, /^[A-Za-z0-9]{16}$/);
  assert.deepEqual(
    daPorta("definirSenhaTemporaria").map((item) => item.argumentos),
    [[await contaDe(pessoa.usuarioId), senha]],
  );

  const linha = await linhaDoPedido(id);
  assert.equal(linha.situacao, "aprovado");
  assert.equal(linha.decidido_por, ladoA.gestorId);
  assert.equal(linha.conferencia, "RG com foto");
  assert.equal(linha.senha_incerta_em, null);
  const autor_id = ladoA.gestorId;
  assert.deepEqual(await auditoriaDe(pessoa.profissionalId), [
    { autor_id, campo: "conferencia_senha", valor_anterior: null, valor_novo: "RG com foto" },
    { autor_id, campo: "pedido_senha", valor_anterior: "aberto", valor_novo: "aprovado" },
    { autor_id, campo: "senha_temporaria", valor_anterior: null, valor_novo: null },
  ]);

  const { aguardando, pedidos: listados } = await listar();
  assert.equal(aguardando, 0);
  const { abertoEm, ultimoPedidoEm, decididoEm, ...resto } = listados[0]!;
  for (const data of [abertoEm, ultimoPedidoEm, decididoEm]) {
    assert.equal(new Date(data as string).toISOString(), data);
  }
  assert.match(String(resto.primeiraOrigem), /^10\.40\.0\.\d+$/);
  assert.deepEqual(resto, {
    id,
    profissionalId: pessoa.profissionalId,
    nome: "Profissional de Teste",
    email: pessoa.email,
    unidade: "UBS Centro",
    clienteNome: "Cliente a",
    situacao: "aprovado",
    vezes: 1,
    primeiraOrigem: resto.primeiraOrigem,
    ultimaOrigem: resto.primeiraOrigem,
    conferencia: "RG com foto",
    decididoPor: "Pessoa gestor",
    concluidoEm: null,
    pediuDeNovo: false,
    senhaIncerta: false,
    suspeitosAntes: 0,
  });

  const guardado = await pool.query(
    `select (select count(*) from pedido_senha t where t::text like $1)::int
          + (select count(*) from auditoria t where t::text like $1)::int as n`,
    [`%${senha}%`],
  );
  assert.equal(guardado.rows[0].n, 0);
  assert.ok(!logs.join("\n").includes(senha));
});

test("C2: conferência ausente, fora do tamanho ou com documento é 400 sem trocar a senha", async () => {
  const id = await abrirPedido(ladoA);
  const casos: [unknown, string][] = [
    [undefined, MENSAGEM_SEM_CONFERENCIA],
    [{}, MENSAGEM_SEM_CONFERENCIA],
    [{ conferencia: 123 }, MENSAGEM_SEM_CONFERENCIA],
    [{ conferencia: " RG " }, MENSAGEM_SEM_CONFERENCIA],
    [{ conferencia: "😀a" }, MENSAGEM_SEM_CONFERENCIA],
    [{ conferencia: "RG com\0foto" }, MENSAGEM_SEM_CONFERENCIA],
    [{ conferencia: "a".repeat(201) }, MENSAGEM_SEM_CONFERENCIA],
    [{ conferencia: "CPF 123.456.789-09" }, MENSAGEM_DOCUMENTO],
    [{ conferencia: "conferido em 24.12.2026" }, MENSAGEM_DOCUMENTO],
  ];
  for (const [corpo, mensagem] of casos) {
    const resposta = await pedir(`/pedidos-senha/${id}/aprovar`, {
      method: "POST",
      token: "tok-gestor-a",
      corpo,
    });
    assert.equal(resposta.status, 400, JSON.stringify(corpo));
    assert.deepEqual(resposta.json, { mensagem });
  }
  assert.deepEqual(daPorta("definirSenhaTemporaria"), []);
  const linha = await linhaDoPedido(id);
  assert.deepEqual([linha.situacao, linha.senha_incerta_em], ["aberto", null]);

  assert.equal((await decidir(id, "aprovar", undefined, "RG em 24/12/2026")).status, 200);
  assert.equal((await decidir(id, "aprovar", undefined, "a".repeat(200))).status, 200);
});

test("C2: gerar outra senha guarda as duas conferências, e pedir de novo só avisa", async () => {
  const pessoa = await criarProfissional(ladoA.clienteId);
  const id = await abrirPedido(pessoa);
  const primeira = await decidir(id, "aprovar", "tok-gestor-a", "Crachá e RG");

  await esqueci(pessoa.email);
  const repetido = await linhaDoPedido(id);
  assert.deepEqual(
    [repetido.situacao, repetido.decidido_por, repetido.vezes],
    ["aprovado", ladoA.gestorId, 2],
  );
  const aviso = await listar();
  assert.equal(aviso.aguardando, 1);
  assert.equal(aviso.pedidos[0]!.pediuDeNovo, true);

  const segunda = await decidir(id, "aprovar", "tok-admin", "CNH com foto");
  assert.equal(segunda.status, 200);
  assert.notEqual(segunda.json.senhaTemporaria, primeira.json.senhaTemporaria);
  const depois = await listar();
  assert.equal(depois.aguardando, 0);
  assert.equal(depois.pedidos[0]!.pediuDeNovo, false);
  assert.equal(depois.pedidos[0]!.decididoPor, "Pessoa admin");
  const auditoria = await auditoriaDe(pessoa.profissionalId);
  assert.deepEqual(
    auditoria.filter((item) => item.campo === "conferencia_senha").map((item) => item.valor_novo).sort(),
    ["CNH com foto", "Crachá e RG"],
  );
});

test("C2: duas aprovações simultâneas trocam a senha uma depois da outra", async () => {
  const id = await abrirPedido(ladoA);
  let emCurso = 0;
  let maximo = 0;
  let gravada = "";
  const { chegou, soltar } = pararPorta();
  const parar = aoDefinirSenha!;
  aoDefinirSenha = async (sub, senha) => {
    emCurso += 1;
    maximo = Math.max(maximo, emCurso);
    await parar(sub, senha);
    gravada = senha;
    emCurso -= 1;
  };
  const terminadas: { senha: string; conferencia: string }[] = [];
  const aprovar = async (conferencia: string) => {
    const resposta = await decidir(id, "aprovar", "tok-gestor-a", conferencia);
    assert.equal(resposta.status, 200);
    terminadas.push({ senha: resposta.json.senhaTemporaria, conferencia });
  };
  const primeira = aprovar("primeira");
  await chegou;
  const segunda = aprovar("segunda");
  try {
    await esperarBloqueio();
    assert.equal(daPorta("definirSenhaTemporaria").length, 1);
  } finally {
    soltar();
    await Promise.all([primeira, segunda]);
  }
  assert.equal(maximo, 1);
  assert.equal(daPorta("definirSenhaTemporaria").length, 2);
  const ultima = terminadas.find((item) => item.conferencia === "segunda")!;
  assert.equal(ultima.senha, gravada);
  assert.equal((await linhaDoPedido(id)).conferencia, "segunda");
});

test("C2: editar a ficha espera a aprovação, e a marca de incerteza já está gravada", async () => {
  const pessoa = await criarProfissional(ladoA.clienteId);
  const id = await abrirPedido(pessoa);
  const { chegou, soltar } = pararPorta();
  const aprovacao = decidir(id, "aprovar");
  await chegou;
  const edicao = pedir(`/profissionais/${pessoa.profissionalId}`, {
    method: "PATCH",
    token: "tok-gestor-a",
    corpo: dadosProfissional(pessoa.email),
  });
  try {
    assert.ok((await linhaDoPedido(id)).senha_incerta_em);
    await esperarBloqueio();
    assert.deepEqual(daPorta("atualizarLogin"), []);
  } finally {
    soltar();
    await Promise.all([aprovacao, edicao]);
  }
  assert.equal((await aprovacao).status, 200);
  assert.equal((await edicao).status, 200, JSON.stringify((await edicao).json));
  assert.equal(daPorta("atualizarLogin").length, 1);
  assert.equal((await linhaDoPedido(id)).senha_incerta_em, null);
});

test("C2: falha na autenticação deixa o pedido incerto até gerar outra senha", async () => {
  const pessoa = await criarProfissional(ladoA.clienteId);
  const id = await abrirPedido(pessoa);
  aoDefinirSenha = async () => {
    throw new Error("autenticação fora");
  };
  const falha = await decidir(id, "aprovar");
  assert.equal(falha.status, 502);
  assert.deepEqual(falha.json, { mensagem: MENSAGEM_INCERTA });
  assert.deepEqual(await auditoriaDe(pessoa.profissionalId), [
    {
      autor_id: ladoA.gestorId,
      campo: "senha_temporaria_incerta",
      valor_anterior: null,
      valor_novo: null,
    },
  ]);
  const [incerto] = (await listar()).pedidos;
  assert.deepEqual([incerto!.situacao, incerto!.senhaIncerta], ["aberto", true]);
  const tentada = daPorta("definirSenhaTemporaria")[0]!.argumentos[1] as string;
  assert.ok(!logs.join("\n").includes(tentada));
  const conta_id = await contaDe(pessoa.usuarioId);
  assert.deepEqual(logs, [JSON.stringify({ evento: "senha_temporaria_incerta", conta_id })]);

  const fechar = await decidir(id, "suspeito");
  assert.equal(fechar.status, 409);
  assert.deepEqual(fechar.json, { mensagem: MENSAGEM_FECHAR_INCERTO });

  aoDefinirSenha = null;
  assert.equal((await decidir(id, "aprovar")).status, 200);
  assert.equal((await listar()).pedidos[0]!.senhaIncerta, false);
});

test("C2: falha do banco depois de trocar a senha também é resultado incerto", async () => {
  const pessoa = await criarProfissional(ladoA.clienteId);
  const id = await abrirPedido(pessoa);
  await pool.query(`
    create function falhar_conferencia() returns trigger as $$
    begin raise exception 'falha simulada'; end;
    $$ language plpgsql;
    create trigger trg_falhar_conferencia before insert on auditoria
      for each row when (new.campo = 'conferencia_senha') execute function falhar_conferencia();
  `);
  try {
    const falha = await decidir(id, "aprovar");
    assert.equal(falha.status, 502);
    assert.deepEqual(falha.json, { mensagem: MENSAGEM_INCERTA });
  } finally {
    await pool.query(
      "drop trigger trg_falhar_conferencia on auditoria; drop function falhar_conferencia()",
    );
  }
  const linha = await linhaDoPedido(id);
  assert.equal(linha.situacao, "aberto");
  assert.ok(linha.senha_incerta_em);
  assert.deepEqual(
    (await auditoriaDe(pessoa.profissionalId)).map((item) => item.campo),
    ["senha_temporaria_incerta"],
  );
});

test("C2: profissional bloqueado depois do pedido não recebe senha", async () => {
  const pessoa = await criarProfissional(ladoA.clienteId);
  const id = await abrirPedido(pessoa);
  await pool.query("update usuario set situacao = 'bloqueado' where id = $1", [pessoa.usuarioId]);
  const resposta = await decidir(id, "aprovar");
  assert.equal(resposta.status, 409);
  assert.deepEqual(resposta.json, { mensagem: "O profissional não está ativo." });
  assert.deepEqual(daPorta("definirSenhaTemporaria"), []);
  assert.equal((await linhaDoPedido(id)).senha_incerta_em, null);
});

test("C2: suspeito fecha o pedido sem mexer na conta, e o próximo pedido mostra o histórico", async () => {
  const pessoa = await criarProfissional(ladoA.clienteId);
  const id = await abrirPedido(pessoa);
  const resposta = await decidir(id, "suspeito");
  assert.equal(resposta.status, 200);
  assert.deepEqual(resposta.json, { situacao: "suspeito" });
  assert.deepEqual(await auditoriaDe(pessoa.profissionalId), [
    {
      autor_id: ladoA.gestorId,
      campo: "pedido_senha",
      valor_anterior: "aberto",
      valor_novo: "suspeito",
    },
  ]);
  const linha = await linhaDoPedido(id);
  assert.equal(linha.decidido_por, ladoA.gestorId);
  assert.ok(linha.decidido_em);

  for (const acao of ["aprovar", "suspeito"] as const) {
    const repetida = await decidir(id, acao);
    assert.equal(repetida.status, 409, acao);
    assert.deepEqual(repetida.json, { mensagem: MENSAGEM_DECIDIDO }, acao);
  }

  const novo = await abrirPedido(pessoa);
  assert.notEqual(novo, id);
  const { aguardando, pedidos: listados } = await listar();
  assert.equal(aguardando, 1);
  assert.deepEqual(
    listados.map((item) => [item.id, item.suspeitosAntes]),
    [
      [novo, 1],
      [id, 0],
    ],
  );

  assert.equal((await decidir(novo, "aprovar")).status, 200);
  assert.equal((await decidir(novo, "suspeito")).status, 409);
  assert.equal(daPorta("definirSenhaTemporaria").length, 1);
});

test("C2: id que não existe ou não é UUID responde 404", async () => {
  for (const id of ["abc", randomUUID()]) {
    for (const acao of ["aprovar", "suspeito"] as const) {
      const resposta = await decidir(id, acao, "tok-admin");
      assert.equal(resposta.status, 404, `${id} ${acao}`);
      assert.deepEqual(resposta.json, { mensagem: MENSAGEM_NAO_ENCONTRADO });
    }
  }
});

test("C4: gestor só vê e decide pedido do próprio cliente, e o admin vê todos", async () => {
  const idA = await abrirPedido(ladoA);
  const idB = await abrirPedido(ladoB);
  const doA = await listar("tok-gestor-a");
  assert.equal(doA.aguardando, 1);
  assert.deepEqual(doA.pedidos.map((item) => item.id), [idA]);
  const doAdmin = await listar("tok-admin");
  assert.equal(doAdmin.aguardando, 2);
  assert.deepEqual(
    doAdmin.pedidos.map((item) => [item.id, item.clienteNome]),
    [
      [idB, "Cliente b"],
      [idA, "Cliente a"],
    ],
  );

  const antes = await linhaDoPedido(idB);
  const auditoriaAntes = await auditoriaDe(ladoB.profissionalId);
  for (const acao of ["aprovar", "suspeito"] as const) {
    const resposta = await decidir(idB, acao, "tok-gestor-a");
    assert.equal(resposta.status, 404, acao);
    assert.deepEqual(resposta.json, { mensagem: MENSAGEM_NAO_ENCONTRADO });
  }
  assert.deepEqual(await linhaDoPedido(idB), antes);
  assert.deepEqual(await auditoriaDe(ladoB.profissionalId), auditoriaAntes);
  assert.deepEqual(daPorta("definirSenhaTemporaria"), []);
  assert.equal((await decidir(idB, "aprovar", "tok-gestor-b")).status, 200);
});

test("C4: pedido de conta que não é de profissional fica fora da lista e da aprovação", async () => {
  const pessoa = await criarProfissional(ladoA.clienteId);
  await pool.query("update usuario set perfil = 'gestor', tipo = 'gestor' where id = $1", [
    pessoa.usuarioId,
  ]);
  const id = randomUUID();
  await pool.query(
    "insert into pedido_senha (id, usuario_id, situacao) values ($1, $2, 'aberto')",
    [id, pessoa.usuarioId],
  );
  for (const token of ["tok-gestor-a", "tok-admin"]) {
    assert.deepEqual(await listar(token), { aguardando: 0, pedidos: [] });
    for (const acao of ["aprovar", "suspeito"] as const) {
      assert.equal((await decidir(id, acao, token)).status, 404, `${token} ${acao}`);
    }
  }
  assert.deepEqual(daPorta("definirSenhaTemporaria"), []);
});

test("C4: profissional e paciente recebem 403 nas três rotas, e sem token é 401", async () => {
  const id = await abrirPedido(ladoA);
  const paciente = await criarUsuarioLocal("paciente", ladoA.clienteId);
  tokens.set("tok-medicina", {
    sub: await contaDe(ladoA.usuarioId),
    email: ladoA.email,
    name: "Profissional de Teste",
    papeis: ["medicina"],
  });
  tokens.set("tok-cidadao", {
    sub: paciente.contaId,
    email: paciente.email,
    name: "Pessoa paciente",
    papeis: ["cidadao"],
  });
  for (const [token, status] of [
    ["tok-medicina", 403],
    ["tok-cidadao", 403],
    [undefined, 401],
  ] as const) {
    const respostas = [
      await pedir("/pedidos-senha", { token }),
      await pedir(`/pedidos-senha/${id}/aprovar`, {
        method: "POST",
        token,
        corpo: { conferencia: "RG com foto" },
      }),
      await pedir(`/pedidos-senha/${id}/suspeito`, { method: "POST", token }),
    ];
    assert.deepEqual(respostas.map((item) => item.status), [status, status, status], token);
  }
  assert.equal((await linhaDoPedido(id)).situacao, "aberto");
  assert.deepEqual(daPorta("definirSenhaTemporaria"), []);
});

/** Um profissional com pedido já aprovado, e o `/eu` dele. */
async function aprovadoComLogin() {
  const pessoa = await criarProfissional(ladoA.clienteId);
  const contaId = await contaDe(pessoa.usuarioId);
  const token = `tok-${pessoa.usuarioId}`;
  tokens.set(token, {
    sub: contaId,
    email: pessoa.email,
    name: "Profissional de Teste",
    papeis: ["medicina"],
  });
  const id = await abrirPedido(pessoa);
  assert.equal((await decidir(id, "aprovar")).status, 200);
  const entrar = async () => {
    const resposta = await pedir("/eu", { token });
    assert.equal(resposta.status, 200, JSON.stringify(resposta.json));
    return resposta.json;
  };
  const conclusoes = async () =>
    (await auditoriaDe(pessoa.profissionalId)).filter((item) => item.valor_novo === "concluido");
  return { ...pessoa, id, contaId, entrar, conclusoes };
}

test("C3: com a senha temporária ainda pendente, entrar não conclui o pedido", async () => {
  const pessoa = await aprovadoComLogin();
  aoLerAcoes = async () => ["UPDATE_PASSWORD"];
  await pessoa.entrar();
  assert.deepEqual(
    daPorta("lerAcoesRequeridas").map((item) => item.argumentos),
    [[pessoa.contaId]],
  );
  const linha = await linhaDoPedido(pessoa.id);
  assert.deepEqual([linha.situacao, linha.concluido_em], ["aprovado", null]);
  assert.deepEqual(await pessoa.conclusoes(), []);
});

test("C3: entrar com a senha nova conclui o pedido uma vez, e a gestão vê a data", async () => {
  const pessoa = await aprovadoComLogin();
  aoLerAcoes = async () => ["UPDATE_PASSWORD"];
  const antes = await pessoa.entrar();
  aoLerAcoes = null;
  assert.deepEqual(await pessoa.entrar(), antes);
  await pessoa.entrar();

  const linha = await linhaDoPedido(pessoa.id);
  assert.equal(linha.situacao, "concluido");
  assert.ok(linha.concluido_em);
  assert.deepEqual(await pessoa.conclusoes(), [
    {
      autor_id: pessoa.usuarioId,
      campo: "pedido_senha",
      valor_anterior: "aprovado",
      valor_novo: "concluido",
    },
  ]);
  const [listado] = (await listar()).pedidos;
  assert.equal(listado!.situacao, "concluido");
  assert.equal(listado!.concluidoEm, linha.concluido_em.toISOString());

  const outra = await decidir(pessoa.id, "aprovar");
  assert.equal(outra.status, 409);
  assert.deepEqual(outra.json, { mensagem: MENSAGEM_DECIDIDO });
});

test("C3: outra senha gerada enquanto o /eu lê a conta não é dada como concluída", async () => {
  const pessoa = await aprovadoComLogin();
  let outra = 0;
  aoLerAcoes = async () => {
    outra = (await decidir(pessoa.id, "aprovar")).status;
    return [];
  };
  await pessoa.entrar();
  assert.equal(outra, 200);
  assert.equal((await linhaDoPedido(pessoa.id)).situacao, "aprovado");
  assert.deepEqual(await pessoa.conclusoes(), []);
  assert.deepEqual(logs, []);
});

test("C3: falha ao concluir não impede a entrada, e o próximo /eu conclui", async () => {
  const pessoa = await aprovadoComLogin();
  const aviso = JSON.stringify({ evento: "conclusao_pedido_senha", usuarioId: pessoa.usuarioId });
  aoLerAcoes = async () => {
    throw new Error("autenticação fora");
  };
  const comFalha = await pessoa.entrar();
  assert.deepEqual(logs, [aviso]);
  assert.equal((await linhaDoPedido(pessoa.id)).situacao, "aprovado");

  // Falha do banco no meio da transação: a situação volta junto com a auditoria.
  aoLerAcoes = null;
  await pool.query(
    `alter table auditoria add constraint falha_de_teste
     check (valor_novo is distinct from 'concluido') not valid`,
  );
  try {
    assert.deepEqual(await pessoa.entrar(), comFalha);
  } finally {
    await pool.query("alter table auditoria drop constraint falha_de_teste");
  }
  assert.deepEqual(logs, [aviso, aviso]);
  assert.equal((await linhaDoPedido(pessoa.id)).situacao, "aprovado");

  assert.deepEqual(await pessoa.entrar(), comFalha);
  assert.equal((await linhaDoPedido(pessoa.id)).situacao, "concluido");
  assert.equal((await pessoa.conclusoes()).length, 1);
});

function senhaDoConvite(profissionalId: string) {
  return pedir(`/profissionais/${profissionalId}/senha-temporaria`, {
    method: "POST",
    token: "tok-gestor-a",
  });
}

test("senha do convite: sai com no-store, e editar a ficha espera a troca terminar", async () => {
  const pessoa = await criarProfissional(ladoA.clienteId, "convite_pendente");
  const { chegou, soltar } = pararPorta();
  const emissao = senhaDoConvite(pessoa.profissionalId);
  await chegou;
  const edicao = pedir(`/profissionais/${pessoa.profissionalId}`, {
    method: "PATCH",
    token: "tok-gestor-a",
    corpo: dadosProfissional(pessoa.email),
  });
  try {
    await esperarBloqueio();
    assert.deepEqual(daPorta("atualizarLogin"), []);
  } finally {
    soltar();
    await Promise.all([emissao, edicao]);
  }
  const resposta = await emissao;
  assert.equal(resposta.status, 200);
  assert.equal(resposta.headers.get("cache-control"), "no-store");
  assert.deepEqual(
    daPorta("definirSenhaTemporaria").map((item) => item.argumentos),
    [[await contaDe(pessoa.usuarioId), resposta.json.senhaTemporaria]],
  );
  assert.equal((await edicao).status, 200, JSON.stringify((await edicao).json));
  assert.equal(daPorta("atualizarLogin").length, 1);
  assert.deepEqual(await auditoriaDe(pessoa.profissionalId), [
    { autor_id: ladoA.gestorId, campo: "senha_temporaria", valor_anterior: null, valor_novo: null },
  ]);
});

test("senha do convite: falha na autenticação é 502, sem auditoria e sem prender a ficha", async () => {
  const pessoa = await criarProfissional(ladoA.clienteId, "convite_pendente");
  aoDefinirSenha = async () => {
    throw new Error("autenticação fora");
  };
  const falha = await senhaDoConvite(pessoa.profissionalId);
  assert.equal(falha.status, 502);
  assert.deepEqual(falha.json, { mensagem: "Não foi possível atualizar o login." });
  assert.deepEqual(await auditoriaDe(pessoa.profissionalId), []);

  aoDefinirSenha = null;
  assert.equal((await senhaDoConvite(pessoa.profissionalId)).status, 200);
  assert.equal((await auditoriaDe(pessoa.profissionalId)).length, 1);
});
