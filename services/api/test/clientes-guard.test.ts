import "reflect-metadata";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "../src/auth/erro.ts";
import {
  abrirSessao,
  conflitoDoGestor,
  escopoDoCliente,
  exigirGestao,
  exigirGestaoLocal,
} from "../src/auth/guard.ts";
import type {
  IdentidadeToken,
  PortasAutenticacao,
  UsuarioAdmin,
} from "../src/auth/portas.ts";
import { migrar } from "../src/db/migrate.ts";
import { criarPool } from "../src/db/pool.ts";
import { abrirBancoDescartavel } from "./banco-descartavel.ts";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SEMENTE = "95c1e000-0000-4000-8000-000000000095";
const pastaBuild = path.join(raiz, "services/api", `.guard-test-${process.pid}`);

let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;
let pool: Pool;
let ValidarControllerCtor: new (pool: Pool, portas: PortasAutenticacao) => {
  validar(
    autorizacao: string,
    res: { status(c: number): { json(b: unknown): void } },
  ): Promise<void>;
};
let GestaoSenhaControllerCtor: new (pool: Pool, portas: PortasAutenticacao) => {
  trocar(autorizacao: string | undefined, corpo: { senhaNova?: unknown }): Promise<{ ok: boolean }>;
};

before(async () => {
  rmSync(pastaBuild, { recursive: true, force: true });
  execFileSync(
    process.execPath,
    [
      path.join(raiz, "services/api/node_modules/typescript/bin/tsc"),
      "-p",
      path.join(raiz, "services/api/tsconfig.json"),
      "--outDir",
      pastaBuild,
      "--incremental",
      "false",
    ],
    { cwd: raiz, stdio: "pipe" },
  );
  const validarMod = (await import(
    pathToFileURL(path.join(pastaBuild, "auth/validar.controller.js")).href
  )) as { ValidarController?: typeof ValidarControllerCtor; default?: { ValidarController?: typeof ValidarControllerCtor } };
  const gsMod = (await import(
    pathToFileURL(path.join(pastaBuild, "auth/gestao-senha.controller.js")).href
  )) as { GestaoSenhaController?: typeof GestaoSenhaControllerCtor; default?: { GestaoSenhaController?: typeof GestaoSenhaControllerCtor } };
  ValidarControllerCtor = (validarMod.ValidarController ?? validarMod.default?.ValidarController)!;
  GestaoSenhaControllerCtor = (gsMod.GestaoSenhaController ?? gsMod.default?.GestaoSenhaController)!;

  banco = await abrirBancoDescartavel("todasaude_g98_");
  pool = criarPool(banco.url);
  await migrar(pool, path.join(raiz, "services/api"));
});

after(async () => {
  if (pool) await pool.end();
  if (banco) await banco.apagar();
  rmSync(pastaBuild, { recursive: true, force: true });
});

function criarPortas(opcoes: {
  tokens: Record<string, IdentidadeToken>;
  contas: Record<string, UsuarioAdmin | (() => Promise<UsuarioAdmin>)>;
  definirSenhaDefinitiva?: (id: string, senha: string) => Promise<void>;
}) {
  let chamadasLerUsuario = 0;
  let chamadasLerAcoes = 0;

  const portas: PortasAutenticacao = {
    async verificarToken(token) {
      return opcoes.tokens[token] ?? null;
    },
    async lerUsuario(sub) {
      chamadasLerUsuario += 1;
      const item = opcoes.contas[sub];
      if (!item) throw new ErroHttp(502, "Não foi possível confirmar o login.");
      return typeof item === "function" ? item() : item;
    },
    async criarUsuario() {
      throw new Error("não esperado");
    },
    async apagarUsuario() {},
    async atualizarLogin() {},
    async definirSenhaTemporaria() {},
    async definirSenhaDefinitiva(id, senha) {
      if (opcoes.definirSenhaDefinitiva) {
        return opcoes.definirSenhaDefinitiva(id, senha);
      }
    },
    async lerAcoesRequeridas(sub) {
      chamadasLerAcoes += 1;
      const item = opcoes.contas[sub];
      if (!item) throw new ErroHttp(502, "Não foi possível confirmar o login.");
      const conta = typeof item === "function" ? await item() : item;
      return conta.senhaTemporaria === true ? ["UPDATE_PASSWORD"] : [];
    },
  };

  return {
    portas,
    get chamadasLerUsuario() {
      return chamadasLerUsuario;
    },
    get chamadasLerAcoes() {
      return chamadasLerAcoes;
    },
  };
}

async function esperarErroHttp(
  acao: () => Promise<unknown>,
  statusEsperado: number,
  mensagemEsperada?: string,
) {
  await assert.rejects(acao, (erro: unknown) => {
    assert.ok(erro instanceof ErroHttp, `esperava ErroHttp, recebeu ${String(erro)}`);
    assert.equal(erro.status, statusEsperado);
    if (mensagemEsperada !== undefined) {
      assert.equal(erro.message, mensagemEsperada);
    }
    return true;
  });
}

test("falha na auditoria do bootstrap não deixa o usuário criado", async () => {
  const sub = `sub-aud-falha-${randomUUID()}`;
  const email = `aud-falha-${randomUUID()}@todasaude.local`;
  const fake = criarPortas({
    tokens: {
      t: { sub, email, name: "Admin Falha", papeis: ["gestao"] },
    },
    contas: {
      [sub]: { email, nome: "Admin Falha", papeis: ["gestao"], senhaTemporaria: false },
    },
  });

  const poolComFalhaAuditoria = {
    query: pool.query.bind(pool),
    async connect() {
      const clienteReal: PoolClient = await pool.connect();
      const queryOriginal = clienteReal.query.bind(clienteReal);
      return new Proxy(clienteReal, {
        get(target, prop, receiver) {
          if (prop === "query") {
            return (sql: unknown, ...resto: unknown[]) => {
              if (typeof sql === "string" && sql.includes("insert into auditoria")) {
                return Promise.reject(new Error("falha simulada na auditoria"));
              }
              return (queryOriginal as (...a: unknown[]) => unknown)(sql, ...resto);
            };
          }
          const valor = Reflect.get(target, prop, receiver);
          return typeof valor === "function" ? valor.bind(target) : valor;
        },
      });
    },
  } as unknown as Pool;

  await assert.rejects(() =>
    exigirGestao("Bearer t", { pool: poolComFalhaAuditoria, portas: fake.portas }),
  );

  const linhas = await pool.query("select id from usuario where conta_id = $1", [sub]);
  assert.equal(linhas.rowCount, 0);
});

test("exigirGestaoLocal chama lerUsuario uma vez e não chama lerAcoesRequeridas", async () => {
  const sub = `sub-local-ok-${randomUUID()}`;
  const id = randomUUID();
  const email = `gestor-ok-${randomUUID()}@todasaude.local`;
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, 'Gestor OK', 'gestor', 'ativo', 'gestor', $4)`,
    [id, sub, email, SEMENTE],
  );

  const fake = criarPortas({
    tokens: {
      tg: { sub, email, name: "Gestor OK", papeis: ["gestao_unidade"] },
    },
    contas: {
      [sub]: { email, nome: "Gestor OK", papeis: ["gestao_unidade"], senhaTemporaria: false },
    },
  });

  const ator = await exigirGestaoLocal("Bearer tg", { pool, portas: fake.portas });
  assert.deepEqual(ator, { usuarioId: id, perfil: "gestor", clienteId: SEMENTE });
  assert.equal(fake.chamadasLerUsuario, 1);
  assert.equal(fake.chamadasLerAcoes, 0);
});

test("combinação recusada responde 403 com mensagemSemPermissao recebida ou default", async () => {
  const sub = `sub-comb-${randomUUID()}`;
  const id = randomUUID();
  const email = `comb-${randomUUID()}@todasaude.local`;
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, 'Gestor Comb', 'gestor', 'ativo', 'gestor', $4)`,
    [id, sub, email, SEMENTE],
  );

  const fake = criarPortas({
    tokens: {
      t: { sub, email, name: "Gestor Comb", papeis: ["gestao"] },
    },
    contas: {
      [sub]: { email, nome: "Gestor Comb", papeis: ["gestao"], senhaTemporaria: false },
    },
  });

  await esperarErroHttp(
    () => exigirGestaoLocal("Bearer t", { pool, portas: fake.portas }, "Sem permissão para cadastrar campanha."),
    403,
    "Sem permissão para cadastrar campanha.",
  );
  await esperarErroHttp(
    () => exigirGestaoLocal("Bearer t", { pool, portas: fake.portas }),
    403,
    "Sem permissão para cadastrar profissional.",
  );
});

test("conta com senhaTemporaria verdadeira recebe 403 Troque a senha para entrar.", async () => {
  const sub = `sub-temp-${randomUUID()}`;
  const id = randomUUID();
  const email = `temp-${randomUUID()}@todasaude.local`;
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, 'Gestor Temp', 'gestor', 'ativo', 'gestor', $4)`,
    [id, sub, email, SEMENTE],
  );

  const fake = criarPortas({
    tokens: {
      t: { sub, email, name: "Gestor Temp", papeis: ["gestao_unidade"] },
    },
    contas: {
      [sub]: { email, nome: "Gestor Temp", papeis: ["gestao_unidade"], senhaTemporaria: true },
    },
  });

  await esperarErroHttp(
    () => exigirGestaoLocal("Bearer t", { pool, portas: fake.portas }),
    403,
    "Troque a senha para entrar.",
  );
});

test("papel gestao sem linha local recebe 401 em exigirGestaoLocal e não cria usuário", async () => {
  const sub = `sub-sem-linha-${randomUUID()}`;
  const email = `sem-linha-${randomUUID()}@todasaude.local`;
  const fake = criarPortas({
    tokens: {
      t: { sub, email, name: "Admin Sem Linha", papeis: ["gestao"] },
    },
    contas: {
      [sub]: { email, nome: "Admin Sem Linha", papeis: ["gestao"], senhaTemporaria: false },
    },
  });

  await esperarErroHttp(
    () => exigirGestaoLocal("Bearer t", { pool, portas: fake.portas }),
    401,
    "Sessão inválida.",
  );

  const linhas = await pool.query("select id from usuario where conta_id = $1", [sub]);
  assert.equal(linhas.rowCount, 0);
});

test("conta ausente na autenticação recebe 502", async () => {
  const sub = `sub-ausente-${randomUUID()}`;
  const fake = criarPortas({
    tokens: {
      t: { sub, email: "x@todasaude.local", name: "X", papeis: ["gestao"] },
    },
    contas: {},
  });

  await esperarErroHttp(
    () => exigirGestaoLocal("Bearer t", { pool, portas: fake.portas }),
    502,
    "Não foi possível confirmar o login.",
  );
});

test("token gestao com lerUsuario devolvendo gestao_unidade, sem linha local, não cria usuário em exigirGestao nem abrirSessao", async () => {
  const sub = `sub-diverg-${randomUUID()}`;
  const email = `diverg-${randomUUID()}@todasaude.local`;
  const fake = criarPortas({
    tokens: {
      t: { sub, email, name: "Diverg", papeis: ["gestao"] },
    },
    contas: {
      [sub]: { email, nome: "Diverg", papeis: ["gestao_unidade"], senhaTemporaria: false },
    },
  });

  await esperarErroHttp(
    () => exigirGestao("Bearer t", { pool, portas: fake.portas }),
    403,
  );
  await esperarErroHttp(
    () => abrirSessao("Bearer t", { pool, portas: fake.portas }),
    401,
    "Sessão inválida.",
  );

  const linhas = await pool.query("select id from usuario where conta_id = $1", [sub]);
  assert.equal(linhas.rowCount, 0);
});

test("linha local já existente com perfil gestor e papel gestao na conta recebe 403 em exigirGestao", async () => {
  const sub = `sub-gestor-exigir-${randomUUID()}`;
  const id = randomUUID();
  const email = `gestor-exigir-${randomUUID()}@todasaude.local`;
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, 'Gestor Existente', 'gestor', 'ativo', 'gestor', $4)`,
    [id, sub, email, SEMENTE],
  );

  const fake = criarPortas({
    tokens: {
      t: { sub, email, name: "Gestor Existente", papeis: ["gestao"] },
    },
    contas: {
      [sub]: { email, nome: "Gestor Existente", papeis: ["gestao"], senhaTemporaria: false },
    },
  });

  await esperarErroHttp(
    () => exigirGestao("Bearer t", { pool, portas: fake.portas }),
    403,
    "Sem permissão.",
  );
});

test("dois bootstraps simultâneos com o mesmo conta_id devolvem o mesmo id de admin sem transação abortada", async () => {
  const sub = `sub-corrida-${randomUUID()}`;
  const email = `corrida-${randomUUID()}@todasaude.local`;
  const fake = criarPortas({
    tokens: {
      t: { sub, email, name: "Admin Corrida", papeis: ["gestao"] },
    },
    contas: {
      [sub]: { email, nome: "Admin Corrida", papeis: ["gestao"], senhaTemporaria: false },
    },
  });

  const [a, b] = await Promise.all([
    exigirGestao("Bearer t", { pool, portas: fake.portas }),
    exigirGestao("Bearer t", { pool, portas: fake.portas }),
  ]);

  assert.equal(a.usuarioId, b.usuarioId);
  const auditorias = await pool.query(
    "select acao from auditoria where ficha = 'usuario' and ficha_id = $1 and acao = 'admin-bootstrap'",
    [a.usuarioId],
  );
  assert.equal(auditorias.rowCount, 1);
});

test("gestor bloqueado e gestor convite_pendente recebem 403 Esta conta está inativa. em exigirGestaoLocal", async () => {
  for (const situacao of ["bloqueado", "convite_pendente"] as const) {
    const sub = `sub-inativo-${situacao}-${randomUUID()}`;
    const id = randomUUID();
    const email = `inativo-${situacao}-${randomUUID()}@todasaude.local`;
    await pool.query(
      `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       values ($1, $2, $3, 'Gestor Inativo', 'gestor', $4, 'gestor', $5)`,
      [id, sub, email, situacao, SEMENTE],
    );

    const fake = criarPortas({
      tokens: {
        t: { sub, email, name: "Gestor Inativo", papeis: ["gestao_unidade"] },
      },
      contas: {
        [sub]: { email, nome: "Gestor Inativo", papeis: ["gestao_unidade"], senhaTemporaria: false },
      },
    });

    await esperarErroHttp(
      () => exigirGestaoLocal("Bearer t", { pool, portas: fake.portas }),
      403,
      "Esta conta está inativa.",
    );
  }
});

test("escopoDoCliente e conflitoDoGestor aplicam regras de admin e gestor", () => {
  const valoresAdmin: unknown[] = ["x"];
  assert.equal(
    escopoDoCliente({ usuarioId: "u1", perfil: "admin", clienteId: null }, "p", valoresAdmin),
    "",
  );
  assert.deepEqual(valoresAdmin, ["x"]);

  const valoresGestor: unknown[] = ["x"];
  assert.equal(
    escopoDoCliente({ usuarioId: "u2", perfil: "gestor", clienteId: SEMENTE }, "p", valoresGestor),
    "p.cliente_id = $2",
  );
  assert.deepEqual(valoresGestor, ["x", SEMENTE]);

  const gestor = { usuarioId: "u2", perfil: "gestor" as const, clienteId: SEMENTE };
  const admin = { usuarioId: "u1", perfil: "admin" as const, clienteId: null };
  assert.equal(conflitoDoGestor(gestor, "Já existe paciente com este CPF."), "Cadastro já existe.");
  assert.equal(conflitoDoGestor(admin, "Já existe paciente com este CPF."), "Já existe paciente com este CPF.");
  assert.equal(
    conflitoDoGestor(gestor, "Não é possível inativar a própria conta."),
    "Não é possível inativar a própria conta.",
  );
  assert.equal(
    conflitoDoGestor(gestor, "A senha já foi definida."),
    "A senha já foi definida.",
  );
});

test("ValidarController casa papel via lerUsuario para gestor/admin e trata erro como 502", async () => {
  const subGestor = `sub-val-gestor-${randomUUID()}`;
  const idGestor = randomUUID();
  const emailGestor = `val-gestor-${randomUUID()}@todasaude.local`;
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, 'Gestor Val', 'gestor', 'ativo', 'gestor', $4)`,
    [idGestor, subGestor, emailGestor, SEMENTE],
  );

  const fakeOk = criarPortas({
    tokens: {
      t: { sub: subGestor, email: emailGestor, name: "Gestor Val", papeis: ["gestao"] },
    },
    contas: {
      [subGestor]: { email: emailGestor, nome: "Gestor Val", papeis: ["gestao_unidade"], senhaTemporaria: true },
    },
  });
  const ctrlOk = new ValidarControllerCtor(pool, fakeOk.portas);

  let status = 0;
  let corpo: unknown = null;
  await ctrlOk.validar("Bearer t", {
    status(c) {
      status = c;
      return {
        json(b) {
          corpo = b;
        },
      };
    },
  });
  assert.equal(status, 200);
  assert.deepEqual(corpo, {
    usuarioId: idGestor,
    perfil: "gestor",
    situacao: "ativo",
    acoesRequeridas: ["UPDATE_PASSWORD"],
    clienteId: SEMENTE,
    clienteNome: "Município de São Paulo",
  });
  assert.equal(fakeOk.chamadasLerUsuario, 1);

  const fakeAusente = criarPortas({
    tokens: { t: { sub: subGestor, email: emailGestor, name: "Gestor Val", papeis: ["gestao_unidade"] } },
    contas: {},
  });
  const ctrlAusente = new ValidarControllerCtor(pool, fakeAusente.portas);
  status = 0;
  corpo = null;
  await ctrlAusente.validar("Bearer t", {
    status(c) {
      status = c;
      return {
        json(b) {
          corpo = b;
        },
      };
    },
  });
  assert.equal(status, 502);
});

test("GestaoSenhaController exige senhaTemporaria, grava auditoria trocar-senha e tolera falha na auditoria", async () => {
  const sub = `sub-gs-${randomUUID()}`;
  const id = randomUUID();
  const email = `gs-${randomUUID()}@todasaude.local`;
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, 'Gestor Senha', 'gestor', 'ativo', 'gestor', $4)`,
    [id, sub, email, SEMENTE],
  );

  let temporaria = true;
  let senhaAtual = "Temp12345";
  const fake = criarPortas({
    tokens: { t: { sub, email, name: "Gestor Senha", papeis: ["gestao_unidade"] } },
    contas: {
      [sub]: async () => ({
        email,
        nome: "Gestor Senha",
        papeis: ["gestao_unidade"],
        senhaTemporaria: temporaria,
      }),
    },
    async definirSenhaDefinitiva(_id, senhaNova) {
      if (senhaNova === senhaAtual) {
        throw new ErroHttp(400, "A senha nova precisa ser diferente da temporária.");
      }
      senhaAtual = senhaNova;
      temporaria = false;
    },
  });

  const ctrl = new GestaoSenhaControllerCtor(pool, fake.portas);

  // Senha repetida → 400 sem auditoria
  await assert.rejects(
    () => ctrl.trocar("Bearer t", { senhaNova: "Temp12345" }),
    (erro: unknown) => {
      const e = erro as { getStatus?: () => number; getResponse?: () => unknown };
      assert.equal(e.getStatus?.(), 400);
      assert.deepEqual(e.getResponse?.(), {
        mensagem: "A senha nova precisa ser diferente da temporária.",
      });
      return true;
    },
  );
  const audAntes = await pool.query(
    "select id from auditoria where ficha = 'usuario' and ficha_id = $1 and acao = 'trocar-senha'",
    [id],
  );
  assert.equal(audAntes.rowCount, 0);

  // Senha nova válida → 200 + auditoria
  const res = await ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" });
  assert.deepEqual(res, { ok: true });
  const audDepois = await pool.query(
    "select id from auditoria where ficha = 'usuario' and ficha_id = $1 and acao = 'trocar-senha'",
    [id],
  );
  assert.equal(audDepois.rowCount, 1);

  // Sem UPDATE_PASSWORD → 403
  await assert.rejects(
    () => ctrl.trocar("Bearer t", { senhaNova: "OutraSenha123" }),
    (erro: unknown) => {
      const e = erro as { getStatus?: () => number; getResponse?: () => unknown };
      assert.equal(e.getStatus?.(), 403);
      assert.deepEqual(e.getResponse?.(), {
        mensagem: "A senha desta conta já foi trocada.",
      });
      return true;
    },
  );

  // Falha na auditoria mantém 200
  temporaria = true;
  const poolFalhaAuditoria = {
    query: (sql: unknown, ...resto: unknown[]) => {
      if (typeof sql === "string" && sql.includes("insert into auditoria")) {
        return Promise.reject(new Error("falha simulada auditoria trocar-senha"));
      }
      return (pool.query as (...a: unknown[]) => unknown)(sql, ...resto);
    },
  } as unknown as Pool;
  const ctrlAudFalha = new GestaoSenhaControllerCtor(poolFalhaAuditoria, fake.portas);
  const resFalha = await ctrlAudFalha.trocar("Bearer t", { senhaNova: "Definitiva456" });
  assert.deepEqual(resFalha, { ok: true });
});
