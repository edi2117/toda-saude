import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer as criarHttp, request as pedidoHttp } from "node:http";
import type { Server } from "node:http";
import { connect, createServer } from "node:net";
import { after, before, test } from "node:test";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { createClient } from "redis";
import { corpoSessao } from "../../../../packages/contracts/src/cadastro.ts";
import { urlDoBanco } from "../db/migrar.ts";
import { migrar } from "../db/migrate.ts";
import { criarPool } from "../db/pool.ts";
import { abrirBancoDescartavel } from "../../test/banco-descartavel.ts";

const raiz = fileURLToPath(new URL("../../../..", import.meta.url));
const AUTENTICACAO = "http://127.0.0.1:4020";
const CHAVE_INTERNA = "todasaude-dev";
const BANCO_AUTENTICACAO = "postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude";
const SEMENTE = "95c1e000-0000-4000-8000-000000000095";
const DDL_AUTENTICACAO_CONTA = `
    create table if not exists autenticacao_conta (
      id text primary key,
      login text not null unique,
      email text not null unique,
      nome text not null,
      senha_hash text not null,
      papel text not null,
      ativo boolean not null default true,
      senha_temporaria boolean not null default false,
      criado_em timestamptz not null default now()
    )
  `;

let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;
const bancoDoServidor = process.env.DATABASE_URL;

function urlDoTeste(): string {
  return banco.url;
}

function apontarParaOServidor(): void {
  if (bancoDoServidor === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = bancoDoServidor;
}

const usuarioId = "11111111-1111-4111-8111-111111111111";
const pacienteId = "22222222-2222-4222-8222-222222222222";

test("setup insere usuario e paciente e le de volta", async () => {
  const pool = criarPool(urlDoBanco());
  try {
    await migrar(pool);
  } finally {
    await pool.end();
  }
  const client = new Client({ connectionString: urlDoBanco() });
  await client.connect();
  try {
    await client.query("DELETE FROM paciente WHERE id = $1", [pacienteId]);
    await client.query("DELETE FROM usuario WHERE id = $1", [usuarioId]);
    await client.query(
      `INSERT INTO usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       VALUES ($1, $2, $3, $4, 'cidadao', 'ativo', 'paciente', $5)`,
      [usuarioId, "conta-task1", "task1-setup@todasaude.local", "Pessoa Task", SEMENTE],
    );
    await client.query(
      `INSERT INTO paciente (
         id, usuario_id, nome, nascimento, cpf, telefone, email,
         logradouro, numero, bairro, municipio, origem, situacao, cliente_id
       ) VALUES (
         $1, $2, $3, '1990-01-02', '12345678901', '11999999999', $4,
         'Rua A', '10', 'Centro', 'Cidade', 'autocadastro', 'ativo', $5
       )`,
      [pacienteId, usuarioId, "Pessoa Task", "task1-setup@todasaude.local", SEMENTE],
    );
    const lido = await client.query<{
      nome: string;
      email: string;
      cpf: string;
      situacao: string;
    }>(
      `SELECT p.nome, p.email, p.cpf, p.situacao
       FROM paciente p
       JOIN usuario u ON u.id = p.usuario_id
       WHERE p.id = $1 AND u.email = $2`,
      [pacienteId, "task1-setup@todasaude.local"],
    );
    assert.equal(lido.rowCount, 1);
    assert.equal(lido.rows[0].nome, "Pessoa Task");
    assert.equal(lido.rows[0].email, "task1-setup@todasaude.local");
    assert.equal(lido.rows[0].cpf, "12345678901");
    assert.equal(lido.rows[0].situacao, "ativo");
    const migracao = await client.query(
      "SELECT nome FROM schema_migracao WHERE nome = '001_cadastro_acesso.sql'",
    );
    assert.equal(migracao.rowCount, 1);
  } finally {
    await client.query("DELETE FROM paciente WHERE id = $1", [pacienteId]);
    await client.query("DELETE FROM usuario WHERE id = $1", [usuarioId]);
    await client.end();
  }
});

const anaUsuario = "33333333-3333-4333-8333-333333333331";
const anaPaciente = "33333333-3333-4333-8333-333333333332";
const biaUsuario = "44444444-4444-4444-8444-444444444441";
const biaPaciente = "44444444-4444-4444-8444-444444444442";
const gestaoUsuario = "55555555-5555-4555-8555-555555555551";

const processos: ChildProcess[] = [];
const chamadasToken = new Map<string, number>();
let subida: Promise<string> | undefined;
let proxyHttp: Server | undefined;
let stubHttp: Server | undefined;

before(async () => {
  banco = await abrirBancoDescartavel("todasaude_cad96_");
  process.env.DATABASE_URL = banco.url;
  const pool = criarPool(banco.url);
  try {
    await migrar(pool);
    await pool.query(DDL_AUTENTICACAO_CONTA);
  } finally {
    await pool.end();
  }
});

after(async () => {
  for (const processo of processos) {
    processo.kill("SIGTERM");
  }
  proxyHttp?.close();
  stubHttp?.close();
  await Promise.all(
    processos.map(
      (processo) =>
        new Promise<void>((resolve) => {
          if (processo.exitCode !== null || processo.signalCode !== null) {
            resolve();
            return;
          }
          processo.once("exit", () => resolve());
        }),
    ),
  );
  apontarParaOServidor();
  if (banco) await banco.apagar();
});

function portaLivre(): Promise<number> {
  return new Promise((resolve, reject) => {
    const escuta = createServer();
    escuta.once("error", reject);
    escuta.listen(0, "127.0.0.1", () => {
      const endereco = escuta.address();
      const porta = typeof endereco === "object" && endereco ? endereco.port : 0;
      escuta.close(() => resolve(porta));
    });
  });
}

function esperarPorta(porta: number): Promise<void> {
  const inicio = Date.now();
  return new Promise((resolve, reject) => {
    const tentar = () => {
      const socket = connect({ host: "127.0.0.1", port: porta });
      socket.once("connect", () => {
        socket.destroy();
        resolve();
      });
      socket.once("error", () => {
        socket.destroy();
        if (Date.now() - inicio > 20000) {
          reject(new Error("api nao subiu"));
          return;
        }
        setTimeout(tentar, 200);
      });
    };
    tentar();
  });
}

function api(): Promise<string> {
  subida ??= iniciar();
  return subida;
}

function abrirProxy(): Promise<string> {
  return new Promise((resolve) => {
    const servidor = criarHttp((req, res) => {
      const pedacos: Buffer[] = [];
      req.on("data", (pedaco: Buffer) => pedacos.push(pedaco));
      req.on("end", () => {
        const corpo = Buffer.concat(pedacos);
        if (req.method === "POST" && (req.url ?? "").endsWith("/v1/sessoes")) {
          let login = "";
          try {
            login = String((JSON.parse(corpo.toString("utf8")) as { login?: unknown }).login ?? "");
          } catch {
            login = "";
          }
          chamadasToken.set(login, (chamadasToken.get(login) ?? 0) + 1);
        }
        const destino = pedidoHttp(
          {
            hostname: "127.0.0.1",
            port: 4020,
            path: req.url,
            method: req.method,
            headers: { ...req.headers, host: "127.0.0.1:4020" },
          },
          (origem) => {
            res.writeHead(origem.statusCode ?? 502, origem.headers);
            origem.pipe(res);
          },
        );
        destino.on("error", () => {
          if (!res.headersSent) {
            res.writeHead(502);
          }
          res.end();
        });
        destino.end(corpo);
      });
    });
    proxyHttp = servidor;
    servidor.listen(0, "127.0.0.1", () => {
      const endereco = servidor.address();
      const porta = typeof endereco === "object" && endereco ? endereco.port : 0;
      resolve(`http://127.0.0.1:${porta}`);
    });
  });
}

function caminhoDoMain(): string {
  const main = ["services/api/dist/main.js", "services/api/dist/src/main.js"].find((caminho) =>
    existsSync(join(raiz, caminho)),
  );
  if (!main) {
    throw new Error("main compilado ausente");
  }
  return main;
}

async function iniciar(): Promise<string> {
  const tsc = [
    join(raiz, "node_modules/typescript/lib/tsc.js"),
    join(raiz, "services/api/node_modules/typescript/lib/tsc.js"),
  ].find((caminho) => existsSync(caminho));
  if (!tsc) {
    throw new Error("typescript ausente");
  }
  await new Promise<void>((resolve, reject) => {
    const filho = spawn(process.execPath, [tsc, "-p", "services/api/tsconfig.build.json"], {
      cwd: raiz,
      stdio: "inherit",
    });
    filho.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`tsc ${code}`))));
  });
  const main = caminhoDoMain();
  const porta = await portaLivre();
  const saida: Buffer[] = [];
  const urlProxy = await abrirProxy();
  const servidor = spawn(process.execPath, [main], {
    cwd: raiz,
    env: {
      ...process.env,
      PORT: String(porta),
      DATABASE_URL: urlDoTeste(),
      AUTENTICACAO_URL: urlProxy,
      REDIS_URL: "redis://127.0.0.1:6379",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  processos.push(servidor);
  servidor.stdout?.on("data", (pedaço: Buffer) => saida.push(pedaço));
  servidor.stderr?.on("data", (pedaço: Buffer) => saida.push(pedaço));
  let encerrou = false;
  servidor.once("exit", (code) => {
    if (!encerrou) {
      process.stderr.write(Buffer.concat(saida).subarray(-2000));
      process.stderr.write(`\napi encerrou com ${code}\n`);
    }
  });
  await esperarPorta(porta);
  encerrou = true;
  return `http://127.0.0.1:${porta}`;
}

async function apiCom(env: Record<string, string>): Promise<string> {
  await api();
  const porta = await portaLivre();
  const filho = spawn(process.execPath, [caminhoDoMain()], {
    cwd: raiz,
    env: {
      ...process.env,
      PORT: String(porta),
      DATABASE_URL: urlDoTeste(),
      AUTENTICACAO_URL: AUTENTICACAO,
      REDIS_URL: "redis://127.0.0.1:6379",
      ...env,
    },
    stdio: "ignore",
  });
  processos.push(filho);
  await esperarPorta(porta);
  return `http://127.0.0.1:${porta}`;
}

function vezesNoToken(email: string): number {
  return chamadasToken.get(email) ?? 0;
}

function semCookie(resposta: Response): void {
  const cookies = typeof resposta.headers.getSetCookie === "function" ? resposta.headers.getSetCookie() : [];
  assert.equal(cookies.some((cookie) => cookie.startsWith("todasaude_sessao=")), false);
}

async function semConjunto(usuarioId: string): Promise<void> {
  const redis = createClient({ url: "redis://127.0.0.1:6379" });
  await redis.connect();
  try {
    assert.equal(await redis.sCard(`usuario:${usuarioId}:sessoes`), 0);
  } finally {
    await redis.quit();
  }
}

async function postar(base: string, email: string, senha: string): Promise<{
  status: number;
  json: unknown;
  chamou: number;
  resposta: Response;
}> {
  const antes = vezesNoToken(email);
  const resposta = await fetch(`${base}/v1/sessao`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, senha }),
  });
  const json = (await resposta.json()) as unknown;
  return { status: resposta.status, json, chamou: vezesNoToken(email) - antes, resposta };
}

async function apagarConta(login: string): Promise<void> {
  const client = new Client({ connectionString: BANCO_AUTENTICACAO });
  await client.connect();
  try {
    await client.query("DELETE FROM autenticacao_conta WHERE login = $1 OR email = $1", [login]);
  } finally {
    await client.end();
  }
}

async function criarConta(
  email: string,
  senha: string,
  papel: string,
  opcoes?: { ativo?: boolean },
): Promise<void> {
  await apagarConta(email);
  const criada = await fetch(`${AUTENTICACAO}/v1/contas`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-chave-interna": CHAVE_INTERNA },
    body: JSON.stringify({ login: email, email, nome: "Pessoa Teste", papel, senha }),
  });
  if (!criada.ok) {
    throw new Error(`criar conta ${criada.status}`);
  }
  if (opcoes?.ativo === false) {
    const client = new Client({ connectionString: BANCO_AUTENTICACAO });
    await client.connect();
    try {
      await client.query("UPDATE autenticacao_conta SET ativo = false WHERE login = $1", [email]);
      const conta = await client.query<{
        id: string;
        login: string;
        email: string;
        nome: string;
        senha_hash: string;
        papel: string;
        ativo: boolean;
        senha_temporaria: boolean;
        criado_em: Date;
      }>(
        `SELECT id, login, email, nome, senha_hash, papel, ativo, senha_temporaria, criado_em
         FROM autenticacao_conta WHERE login = $1`,
        [email],
      );
      const linha = conta.rows[0];
      if (linha) {
        const descartavel = new Client({ connectionString: urlDoTeste() });
        await descartavel.connect();
        try {
          await descartavel.query(
            `INSERT INTO autenticacao_conta
               (id, login, email, nome, senha_hash, papel, ativo, senha_temporaria, criado_em)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             ON CONFLICT (id) DO UPDATE SET ativo = EXCLUDED.ativo`,
            [
              linha.id,
              linha.login,
              linha.email,
              linha.nome,
              linha.senha_hash,
              linha.papel,
              linha.ativo,
              linha.senha_temporaria,
              linha.criado_em,
            ],
          );
        } finally {
          await descartavel.end();
        }
      }
    } finally {
      await client.end();
    }
  }
}

async function limparBanco(emails: string[], cpfs: string[], usuarios: string[], pacientes: string[]): Promise<void> {
  const client = new Client({ connectionString: urlDoTeste() });
  await client.connect();
  try {
    await client.query("DELETE FROM paciente WHERE id = ANY($1::uuid[]) OR email = ANY($2::text[]) OR cpf = ANY($3::text[])", [
      pacientes,
      emails,
      cpfs,
    ]);
    await client.query("DELETE FROM usuario WHERE id = ANY($1::uuid[]) OR email = ANY($2::text[])", [usuarios, emails]);
  } finally {
    await client.end();
  }
}

async function inserirPessoa(opcoes: {
  usuarioId: string;
  pacienteId?: string;
  email: string;
  nome: string;
  cpf?: string;
  tipo: "cidadao" | "profissional" | "administrador";
  situacao?: "ativo" | "bloqueado" | "convite_pendente";
  pacienteSituacao?: "ativo" | "inativo";
  contaId: string;
}): Promise<void> {
  const client = new Client({ connectionString: urlDoTeste() });
  await client.connect();
  try {
    await client.query(
      `INSERT INTO usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        opcoes.usuarioId,
        opcoes.contaId,
        opcoes.email,
        opcoes.nome,
        opcoes.tipo,
        opcoes.situacao ?? "ativo",
        opcoes.tipo === "administrador" ? "admin" : opcoes.tipo === "profissional" ? "profissional" : "paciente",
        opcoes.tipo === "administrador" ? null : SEMENTE,
      ],
    );
    if (opcoes.pacienteId && opcoes.cpf) {
      await client.query(
        `INSERT INTO paciente (
           id, usuario_id, nome, nascimento, cpf, telefone, email,
           logradouro, numero, bairro, municipio, origem, situacao, cliente_id
         ) VALUES (
           $1, $2, $3, '1991-04-05', $4, '11988887777', $5,
           'Rua B', '20', 'Centro', 'Cidade', 'autocadastro', $6, $7
         )`,
        [
          opcoes.pacienteId,
          opcoes.usuarioId,
          opcoes.nome,
          opcoes.cpf,
          opcoes.email,
          opcoes.pacienteSituacao ?? "ativo",
          SEMENTE,
        ],
      );
    }
  } finally {
    await client.end();
  }
}

function cookieDaResposta(resposta: Response): string {
  const cookies = typeof resposta.headers.getSetCookie === "function" ? resposta.headers.getSetCookie() : [];
  const sessao = cookies.find((cookie) => cookie.startsWith("todasaude_sessao="));
  if (!sessao) {
    throw new Error("resposta sem cookie de sessao");
  }
  return sessao;
}

test("entra e vê só a própria ficha", async () => {
  const emailAna = "task2-ana@todasaude.local";
  const emailBia = "task2-bia@todasaude.local";
  const senha = "senha-task2";
  await limparBanco(
    [emailAna, emailBia],
    ["10000000001", "10000000002"],
    [anaUsuario, biaUsuario],
    [anaPaciente, biaPaciente],
  );
  try {
    await criarConta(emailAna, senha, "cidadao");
    await criarConta(emailBia, senha, "cidadao");
    await inserirPessoa({
      usuarioId: anaUsuario,
      pacienteId: anaPaciente,
      email: emailAna,
      nome: "Ana Task2",
      cpf: "10000000001",
      tipo: "cidadao",
      contaId: emailAna,
    });
    await inserirPessoa({
      usuarioId: biaUsuario,
      pacienteId: biaPaciente,
      email: emailBia,
      nome: "Bia Task2",
      cpf: "10000000002",
      tipo: "cidadao",
      contaId: emailBia,
    });
    const base = await api();
    const corpo = corpoSessao.parse({ email: emailAna, senha });
    const entrada = await fetch(`${base}/v1/sessao`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3011",
      },
      body: JSON.stringify(corpo),
    });
    const texto = await entrada.text();
    assert.equal(entrada.status, 200);
    assert.deepEqual(JSON.parse(texto), { papel: "cidadao" });
    assert.equal(texto.includes("accessToken"), false);
    assert.equal(texto.includes("refresh_token"), false);
    assert.equal(entrada.headers.get("authorization"), null);
    assert.equal(entrada.headers.get("access-control-allow-credentials"), "true");
    assert.equal(entrada.headers.get("access-control-allow-origin"), "http://localhost:3011");
    const setCookie = cookieDaResposta(entrada);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/);
    assert.match(setCookie, /Path=\//);
    const id = setCookie.split(";")[0]?.slice("todasaude_sessao=".length) ?? "";
    const maxAge = Number(/Max-Age=(\d+)/.exec(setCookie)?.[1]);
    const redis = createClient({ url: "redis://127.0.0.1:6379" });
    await redis.connect();
    try {
      const gravada = await redis.get(`sessao:${id}`);
      assert.ok(gravada);
      const sessao = JSON.parse(gravada) as {
        usuarioId: string;
        pacienteId: string | null;
        papel: string;
        accessToken: string;
      };
      assert.equal(sessao.usuarioId, anaUsuario);
      assert.equal(sessao.pacienteId, anaPaciente);
      assert.equal(sessao.papel, "cidadao");
      assert.equal(typeof sessao.accessToken, "string");
      assert.equal(texto.includes(sessao.accessToken), false);
      const ttl = await redis.ttl(`sessao:${id}`);
      assert.ok(Math.abs(ttl - maxAge) <= 2);
      const ficha = await fetch(`${base}/v1/eu/cadastro`, {
        headers: { cookie: `todasaude_sessao=${id}` },
      });
      assert.equal(ficha.status, 200);
      const lida = (await ficha.json()) as { id: string; nome: string; nascimento: string; fotoUrl: string | null; situacao: string };
      assert.equal(lida.id, anaPaciente);
      assert.notEqual(lida.id, biaPaciente);
      assert.equal(lida.nome, "Ana Task2");
      assert.equal(lida.nascimento, "1991-04-05");
      assert.equal(lida.fotoUrl, null);
      assert.equal(lida.situacao, "ativo");
      await redis.del(`sessao:${id}`);
      await redis.del(`usuario:${anaUsuario}:sessoes`);
    } finally {
      await redis.quit();
    }
  } finally {
    await limparBanco(
      [emailAna, emailBia],
      ["10000000001", "10000000002"],
      [anaUsuario, biaUsuario],
      [anaPaciente, biaPaciente],
    );
    await apagarConta(emailAna);
    await apagarConta(emailBia);
  }
});

test("gestão entra sem ficha de paciente", async () => {
  const email = "task2-gestao@todasaude.local";
  const senha = "senha-task2-gestao";
  await limparBanco([email], [], [gestaoUsuario], []);
  try {
    await criarConta(email, senha, "gestao");
    await inserirPessoa({
      usuarioId: gestaoUsuario,
      email,
      nome: "Gestao Task2",
      tipo: "administrador",
      contaId: email,
    });
    const base = await api();
    const entrada = await fetch(`${base}/v1/sessao`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corpoSessao.parse({ email, senha })),
    });
    const texto = await entrada.text();
    assert.equal(entrada.status, 200);
    assert.deepEqual(JSON.parse(texto), { papel: "gestao" });
    assert.equal(texto.includes("accessToken"), false);
    const setCookie = cookieDaResposta(entrada);
    const id = setCookie.split(";")[0]?.slice("todasaude_sessao=".length) ?? "";
    const redis = createClient({ url: "redis://127.0.0.1:6379" });
    await redis.connect();
    try {
      const gravada = await redis.get(`sessao:${id}`);
      assert.ok(gravada);
      const sessao = JSON.parse(gravada) as { pacienteId: string | null; papel: string };
      assert.equal(sessao.pacienteId, null);
      assert.equal(sessao.papel, "gestao");
      const ficha = await fetch(`${base}/v1/eu/cadastro`, {
        headers: { cookie: `todasaude_sessao=${id}` },
      });
      assert.equal(ficha.status, 403);
      assert.deepEqual(await ficha.json(), { erro: "sem_permissao" });
      await redis.del(`sessao:${id}`);
      await redis.del(`usuario:${gestaoUsuario}:sessoes`);
    } finally {
      await redis.quit();
    }
  } finally {
    await limparBanco([email], [], [gestaoUsuario], []);
    await apagarConta(email);
  }
});

const corpoCredenciais = { erro: "credenciais", mensagem: "E-mail ou senha não conferem." };
const corpoInativa = { erro: "conta_inativa", mensagem: "Esta conta está inativa." };

test("senha errada e e-mail desconhecido", async () => {
  const email = "task3-senha@todasaude.local";
  const desligado = "task3-desligado@todasaude.local";
  const senha = "senha-task3-certa";
  const usuarioId = "71717171-7171-4171-8171-717171717101";
  const pacienteId = "71717171-7171-4171-8171-717171717102";
  const offUsuario = "71717171-7171-4171-8171-717171717103";
  const offPaciente = "71717171-7171-4171-8171-717171717104";
  await limparBanco([email, desligado], ["10000000021", "10000000022"], [usuarioId, offUsuario], [pacienteId, offPaciente]);
  try {
    await criarConta(email, senha, "cidadao");
    await criarConta(desligado, senha, "cidadao", { ativo: false });
    await inserirPessoa({
      usuarioId,
      pacienteId,
      email,
      nome: "Senha Task3",
      cpf: "10000000021",
      tipo: "cidadao",
      contaId: email,
    });
    await inserirPessoa({
      usuarioId: offUsuario,
      pacienteId: offPaciente,
      email: desligado,
      nome: "Desligado Task3",
      cpf: "10000000022",
      tipo: "cidadao",
      contaId: desligado,
    });
    const base = await api();
    const errada = await postar(base, email, "senha-task3-errada");
    const desconhecido = await postar(base, "task3-ninguem@todasaude.local", senha);
    const desligadoResposta = await postar(base, desligado, senha);
    assert.equal(errada.status, 401);
    assert.equal(desconhecido.status, 401);
    assert.deepEqual(errada.json, corpoCredenciais);
    assert.deepEqual(desconhecido.json, errada.json);
    assert.deepEqual(desligadoResposta.json, corpoCredenciais);
    assert.equal(errada.chamou, 1);
    assert.equal(desconhecido.chamou, 0);
    assert.equal(desligadoResposta.chamou, 1);
    semCookie(errada.resposta);
    semCookie(desconhecido.resposta);
    semCookie(desligadoResposta.resposta);
    await semConjunto(usuarioId);
    await semConjunto(offUsuario);
  } finally {
    await limparBanco([email, desligado], ["10000000021", "10000000022"], [usuarioId, offUsuario], [pacienteId, offPaciente]);
    await apagarConta(email);
    await apagarConta(desligado);
  }
});

test("conta inativa não entra", async () => {
  const bloqueado = "task3-bloqueado@todasaude.local";
  const convite = "task3-convite@todasaude.local";
  const inativo = "task3-inativo@todasaude.local";
  const ids = [
    "71717171-7171-4171-8171-717171717111",
    "71717171-7171-4171-8171-717171717112",
    "71717171-7171-4171-8171-717171717113",
  ];
  const pacienteInativo = "71717171-7171-4171-8171-717171717114";
  await limparBanco([bloqueado, convite, inativo], ["10000000023"], ids, [pacienteInativo]);
  try {
    await inserirPessoa({
      usuarioId: ids[0],
      email: bloqueado,
      nome: "Bloqueado Task3",
      tipo: "cidadao",
      situacao: "bloqueado",
      contaId: bloqueado,
    });
    await inserirPessoa({
      usuarioId: ids[1],
      email: convite,
      nome: "Convite Task3",
      tipo: "cidadao",
      situacao: "convite_pendente",
      contaId: convite,
    });
    await inserirPessoa({
      usuarioId: ids[2],
      pacienteId: pacienteInativo,
      email: inativo,
      nome: "Inativo Task3",
      cpf: "10000000023",
      tipo: "cidadao",
      pacienteSituacao: "inativo",
      contaId: inativo,
    });
    const base = await api();
    const senhaErrada = "senha-task3-errada";
    for (const email of [bloqueado, convite, inativo]) {
      const resposta = await postar(base, email, senhaErrada);
      assert.equal(resposta.status, 403);
      assert.deepEqual(resposta.json, corpoInativa);
      assert.equal(resposta.chamou, 0);
      semCookie(resposta.resposta);
    }
    for (const id of ids) {
      await semConjunto(id);
    }
  } finally {
    await limparBanco([bloqueado, convite, inativo], ["10000000023"], ids, [pacienteInativo]);
  }
});

test("cidadão sem ficha", async () => {
  const email = "task3-semficha@todasaude.local";
  const usuarioId = "71717171-7171-4171-8171-717171717121";
  await limparBanco([email], [], [usuarioId], []);
  try {
    await inserirPessoa({
      usuarioId,
      email,
      nome: "Sem Ficha Task3",
      tipo: "cidadao",
      contaId: email,
    });
    const base = await api();
    const resposta = await postar(base, email, "senha-task3-errada");
    assert.equal(resposta.status, 403);
    assert.deepEqual(resposta.json, { erro: "sem_ficha" });
    assert.equal(resposta.chamou, 0);
    semCookie(resposta.resposta);
    await semConjunto(usuarioId);
  } finally {
    await limparBanco([email], [], [usuarioId], []);
  }
});

test("papel desconhecido ou divergente", async () => {
  const desconhecido = "task3-desconhecido@todasaude.local";
  const diverge = "task3-diverge@todasaude.local";
  const senha = "senha-task3-certa";
  const usuarios = [
    "71717171-7171-4171-8171-717171717131",
    "71717171-7171-4171-8171-717171717135",
  ];
  const pacientes = [
    "71717171-7171-4171-8171-717171717132",
    "71717171-7171-4171-8171-717171717136",
  ];
  const cpfs = ["10000000024", "10000000026"];
  await limparBanco([desconhecido, diverge], cpfs, usuarios, pacientes);
  try {
    await criarConta(desconhecido, senha, "papel-inexistente");
    await criarConta(diverge, senha, "gestao");
    const pessoas = [
      { email: desconhecido, usuarioId: usuarios[0], pacienteId: pacientes[0], cpf: cpfs[0], nome: "Papel Desconhecido" },
      { email: diverge, usuarioId: usuarios[1], pacienteId: pacientes[1], cpf: cpfs[1], nome: "Diverge" },
    ];
    for (const pessoa of pessoas) {
      await inserirPessoa({ ...pessoa, tipo: "cidadao", contaId: pessoa.email });
    }
    const base = await api();
    const ausente = await postar(base, desconhecido, senha);
    const divergente = await postar(base, diverge, senha);
    assert.equal(ausente.status, 503);
    assert.deepEqual(ausente.json, { erro: "papel" });
    assert.equal(ausente.chamou, 1);
    assert.equal(divergente.status, 403);
    assert.deepEqual(divergente.json, { erro: "papel_divergente" });
    assert.equal(divergente.chamou, 1);
    semCookie(ausente.resposta);
    semCookie(divergente.resposta);
    for (const id of usuarios) {
      await semConjunto(id);
    }
  } finally {
    await limparBanco([desconhecido, diverge], cpfs, usuarios, pacientes);
    await apagarConta(desconhecido);
    await apagarConta(diverge);
  }
});

test("autenticação indisponível e redis sem gravação", async () => {
  const email = "task3-fora@todasaude.local";
  const senha = "senha-task3-certa";
  const usuarioId = "71717171-7171-4171-8171-717171717141";
  const pacienteId = "71717171-7171-4171-8171-717171717142";
  await limparBanco([email], ["10000000027"], [usuarioId], [pacienteId]);
  try {
    await criarConta(email, senha, "cidadao");
    await inserirPessoa({
      usuarioId,
      pacienteId,
      email,
      nome: "Fora Task3",
      cpf: "10000000027",
      tipo: "cidadao",
      contaId: email,
    });
    const mudo = await new Promise<string>((resolve) => {
      const servidor = criarHttp((_req, res) => {
        res.writeHead(500);
        res.end();
      });
      stubHttp = servidor;
      servidor.listen(0, "127.0.0.1", () => {
        const endereco = servidor.address();
        const porta = typeof endereco === "object" && endereco ? endereco.port : 0;
        resolve(`http://127.0.0.1:${porta}`);
      });
    });
    const baseFora = await apiCom({ AUTENTICACAO_URL: "http://127.0.0.1:9" });
    const baseCinco = await apiCom({ AUTENTICACAO_URL: mudo });
    const baseRedis = await apiCom({ REDIS_URL: "redis://127.0.0.1:6399" });
    const fora = await postar(baseFora, email, senha);
    const cinco = await postar(baseCinco, email, senha);
    const redis = await postar(baseRedis, email, senha);
    assert.equal(fora.status, 503);
    assert.deepEqual(fora.json, { erro: "autenticacao" });
    assert.equal(cinco.status, 503);
    assert.deepEqual(cinco.json, { erro: "autenticacao" });
    assert.equal(redis.status, 503);
    assert.deepEqual(redis.json, { erro: "redis" });
    semCookie(fora.resposta);
    semCookie(cinco.resposta);
    semCookie(redis.resposta);
    await semConjunto(usuarioId);
  } finally {
    await limparBanco([email], ["10000000027"], [usuarioId], [pacienteId]);
    await apagarConta(email);
  }
});
