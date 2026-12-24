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
  MENSAGEM_LIMITE,
  MENSAGEM_PEDIDO,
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
  },
  async definirSenhaDefinitiva(sub, senha) {
    chamadas.push({ porta: "definirSenhaDefinitiva", argumentos: [sub, senha] });
  },
  async lerAcoesRequeridas(sub) {
    chamadas.push({ porta: "lerAcoesRequeridas", argumentos: [sub] });
    return [];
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

async function criarProfissional(
  clienteId: string,
  situacao: "ativo" | "convite_pendente" | "bloqueado" = "ativo",
): Promise<{ profissionalId: string; usuarioId: string; email: string }> {
  const email = `prof.${randomUUID()}@teste.local`;
  const criado = await pedir("/profissionais", {
    token: "tok-admin",
    corpo: {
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
      clienteId,
    },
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
