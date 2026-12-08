import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { connect, createServer } from "node:net";
import { after, test } from "node:test";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { createClient } from "redis";
import { corpoSessao } from "../../../../packages/contracts/src/cadastro.ts";
import { migrar, urlDoBanco } from "../db/migrar.ts";

const raiz = fileURLToPath(new URL("../../../..", import.meta.url));
const KEYCLOAK = "http://127.0.0.1:8080";
const BANCO = "postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude";

const usuarioId = "11111111-1111-4111-8111-111111111111";
const pacienteId = "22222222-2222-4222-8222-222222222222";

test("setup insere usuario e paciente e le de volta", async () => {
  await migrar();
  const client = new Client({ connectionString: urlDoBanco() });
  await client.connect();
  try {
    await client.query("DELETE FROM paciente WHERE id = $1", [pacienteId]);
    await client.query("DELETE FROM usuario WHERE id = $1", [usuarioId]);
    await client.query(
      `INSERT INTO usuario (id, keycloak_id, email, nome, tipo, situacao)
       VALUES ($1, $2, $3, $4, 'cidadao', 'ativo')`,
      [usuarioId, "kc-task1", "task1-setup@todasaude.local", "Pessoa Task"],
    );
    await client.query(
      `INSERT INTO paciente (
         id, usuario_id, nome, nascimento, cpf, telefone, email,
         logradouro, numero, bairro, municipio, origem, situacao
       ) VALUES (
         $1, $2, $3, '1990-01-02', '12345678901', '11999999999', $4,
         'Rua A', '10', 'Centro', 'Cidade', 'autocadastro', 'ativo'
       )`,
      [pacienteId, usuarioId, "Pessoa Task", "task1-setup@todasaude.local"],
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

let servidor: ChildProcess | undefined;
let subida: Promise<string> | undefined;

after(() => {
  servidor?.kill("SIGTERM");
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
  const main = ["services/api/dist/main.js", "services/api/dist/src/main.js"].find((caminho) =>
    existsSync(join(raiz, caminho)),
  );
  if (!main) {
    throw new Error("main compilado ausente");
  }
  const porta = await portaLivre();
  const saida: Buffer[] = [];
  servidor = spawn(process.execPath, [main], {
    cwd: raiz,
    env: {
      ...process.env,
      PORT: String(porta),
      DATABASE_URL: BANCO,
      KEYCLOAK_URL: KEYCLOAK,
      REDIS_URL: "redis://127.0.0.1:6379",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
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

async function tokenAdmin(): Promise<string> {
  const resposta = await fetch(`${KEYCLOAK}/realms/master/protocol/openid-connect/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: "admin-cli",
      grant_type: "password",
      username: "admin",
      password: "admin",
    }),
  });
  if (!resposta.ok) {
    throw new Error(`token admin ${resposta.status}`);
  }
  const json = (await resposta.json()) as { access_token: string };
  return json.access_token;
}

async function apagarUsuariosKeycloak(token: string, email: string): Promise<void> {
  for (const consulta of [`email=${encodeURIComponent(email)}&exact=true`, `username=${encodeURIComponent(email)}&exact=true`]) {
    const resposta = await fetch(`${KEYCLOAK}/admin/realms/todasaude/users?${consulta}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!resposta.ok) {
      continue;
    }
    const usuarios = (await resposta.json()) as { id: string }[];
    for (const usuario of usuarios) {
      await fetch(`${KEYCLOAK}/admin/realms/todasaude/users/${usuario.id}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}` },
      });
    }
  }
}

async function criarNoKeycloak(email: string, senha: string, papel: string): Promise<void> {
  const token = await tokenAdmin();
  await apagarUsuariosKeycloak(token, email);
  const criado = await fetch(`${KEYCLOAK}/admin/realms/todasaude/users`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      username: email,
      email,
      firstName: "Pessoa",
      lastName: "Teste",
      enabled: true,
      emailVerified: true,
    }),
  });
  if (criado.status !== 201) {
    throw new Error(`criar usuario keycloak ${criado.status}`);
  }
  const location = criado.headers.get("location") ?? "";
  const id = location.split("/").pop();
  if (!id) {
    throw new Error("keycloak sem id");
  }
  const senhaGravada = await fetch(`${KEYCLOAK}/admin/realms/todasaude/users/${id}/reset-password`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ type: "password", value: senha, temporary: false }),
  });
  if (senhaGravada.status !== 204) {
    throw new Error(`senha keycloak ${senhaGravada.status}`);
  }
  const papelResposta = await fetch(`${KEYCLOAK}/admin/realms/todasaude/roles/${papel}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!papelResposta.ok) {
    throw new Error(`papel ${papel} ${papelResposta.status}`);
  }
  const papelJson = (await papelResposta.json()) as { id: string; name: string };
  const mapa = await fetch(`${KEYCLOAK}/admin/realms/todasaude/users/${id}/role-mappings/realm`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify([{ id: papelJson.id, name: papelJson.name }]),
  });
  if (mapa.status !== 204 && mapa.status !== 201) {
    throw new Error(`mapa de papel ${mapa.status}`);
  }
}

async function limparBanco(emails: string[], cpfs: string[], usuarios: string[], pacientes: string[]): Promise<void> {
  const client = new Client({ connectionString: BANCO });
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
  tipo: "cidadao" | "administrador";
  keycloakId: string;
}): Promise<void> {
  const client = new Client({ connectionString: BANCO });
  await client.connect();
  try {
    await client.query(
      `INSERT INTO usuario (id, keycloak_id, email, nome, tipo, situacao)
       VALUES ($1, $2, $3, $4, $5, 'ativo')`,
      [opcoes.usuarioId, opcoes.keycloakId, opcoes.email, opcoes.nome, opcoes.tipo],
    );
    if (opcoes.pacienteId && opcoes.cpf) {
      await client.query(
        `INSERT INTO paciente (
           id, usuario_id, nome, nascimento, cpf, telefone, email,
           logradouro, numero, bairro, municipio, origem, situacao
         ) VALUES (
           $1, $2, $3, '1991-04-05', $4, '11988887777', $5,
           'Rua B', '20', 'Centro', 'Cidade', 'autocadastro', 'ativo'
         )`,
        [opcoes.pacienteId, opcoes.usuarioId, opcoes.nome, opcoes.cpf, opcoes.email],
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
    await criarNoKeycloak(emailAna, senha, "cidadao");
    await criarNoKeycloak(emailBia, senha, "cidadao");
    await inserirPessoa({
      usuarioId: anaUsuario,
      pacienteId: anaPaciente,
      email: emailAna,
      nome: "Ana Task2",
      cpf: "10000000001",
      tipo: "cidadao",
      keycloakId: emailAna,
    });
    await inserirPessoa({
      usuarioId: biaUsuario,
      pacienteId: biaPaciente,
      email: emailBia,
      nome: "Bia Task2",
      cpf: "10000000002",
      tipo: "cidadao",
      keycloakId: emailBia,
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
    const token = await tokenAdmin();
    await apagarUsuariosKeycloak(token, emailAna);
    await apagarUsuariosKeycloak(token, emailBia);
  }
});

test("gestão entra sem ficha de paciente", async () => {
  const email = "task2-gestao@todasaude.local";
  const senha = "senha-task2-gestao";
  await limparBanco([email], [], [gestaoUsuario], []);
  try {
    await criarNoKeycloak(email, senha, "gestao");
    await inserirPessoa({
      usuarioId: gestaoUsuario,
      email,
      nome: "Gestao Task2",
      tipo: "administrador",
      keycloakId: email,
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
    const token = await tokenAdmin();
    await apagarUsuariosKeycloak(token, email);
  }
});
