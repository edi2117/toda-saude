import "reflect-metadata";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Logger } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "../src/auth/erro.ts";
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
const pastaBuild = path.join(raiz, "services/api", `.atendimento-senha-test-${process.pid}`);

type ValidarCtor = new (pool: Pool, portas: PortasAutenticacao) => {
  validar(
    autorizacao: string,
    res: { status(c: number): { json(b: unknown): void } },
  ): Promise<void>;
};
type AtendimentoSenhaCtor = new (pool: Pool, portas: PortasAutenticacao) => {
  trocar(autorizacao: string | undefined, corpo: { senhaNova?: unknown }): Promise<{ ok: boolean }>;
};

let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;
let pool: Pool;
let ValidarController: ValidarCtor;
let AtendimentoSenhaController: AtendimentoSenhaCtor;
let portasDaAutenticacao: (env: NodeJS.ProcessEnv) => PortasAutenticacao;

async function importarCompilado<T>(arquivo: string, nome: string): Promise<T> {
  const modulo = (await import(pathToFileURL(path.join(pastaBuild, arquivo)).href)) as Record<
    string,
    unknown
  > & { default?: Record<string, unknown> };
  const valor = modulo[nome] ?? modulo.default?.[nome];
  assert.ok(valor, `${nome} não exportado em ${arquivo}`);
  return valor as T;
}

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
  ValidarController = await importarCompilado("auth/validar.controller.js", "ValidarController");
  AtendimentoSenhaController = await importarCompilado(
    "auth/atendimento-senha.controller.js",
    "AtendimentoSenhaController",
  );
  portasDaAutenticacao = await importarCompilado("auth/autenticacao.js", "portasDaAutenticacao");

  banco = await abrirBancoDescartavel("todasaude_g104_");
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
  const senhasEnviadas: Array<{ sub: string; senha: string }> = [];

  async function lerConta(sub: string): Promise<UsuarioAdmin> {
    const item = opcoes.contas[sub];
    if (!item) throw new ErroHttp(502, "Não foi possível confirmar o login.");
    return typeof item === "function" ? item() : item;
  }

  const portas: PortasAutenticacao = {
    async verificarToken(token) {
      return opcoes.tokens[token] ?? null;
    },
    lerUsuario: lerConta,
    async criarUsuario() {
      throw new Error("não esperado");
    },
    async apagarUsuario() {},
    async atualizarLogin() {},
    async definirSenhaTemporaria() {},
    async definirSenhaDefinitiva(id, senha) {
      senhasEnviadas.push({ sub: id, senha });
      await opcoes.definirSenhaDefinitiva?.(id, senha);
    },
    async lerAcoesRequeridas(sub) {
      return (await lerConta(sub)).senhaTemporaria === true ? ["UPDATE_PASSWORD"] : [];
    },
  };

  return { portas, senhasEnviadas };
}

async function criarProfissional(situacao: "ativo" | "convite_pendente" | "bloqueado") {
  const sub = `sub-prof-${randomUUID()}`;
  const usuarioId = randomUUID();
  const fichaId = randomUUID();
  const email = `prof-${randomUUID()}@todasaude.local`;
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, 'Ana Souza', 'profissional', $4, 'profissional', $5)`,
    [usuarioId, sub, email, situacao, SEMENTE],
  );
  await pool.query(
    `insert into profissional (
       id, usuario_id, cbo, papel, conselho, numero_conselho, uf_conselho,
       unidade, equipe, microarea, cliente_id
     ) values ($1, $2, '225130', 'medicina', 'CRM', '', 'SP', 'UBS Centro', 'Equipe 1', '01', $3)`,
    [fichaId, usuarioId, SEMENTE],
  );
  return { sub, usuarioId, fichaId, email };
}

function identidadeDe(prof: { sub: string; email: string }, papel: string): IdentidadeToken {
  return { sub: prof.sub, email: prof.email, name: "Ana Souza", papeis: [papel] };
}

async function lerSituacao(usuarioId: string): Promise<string | undefined> {
  const linha = await pool.query<{ situacao: string }>(
    "select situacao from usuario where id = $1",
    [usuarioId],
  );
  return linha.rows[0]?.situacao;
}

async function lerAuditoria(autorId: string) {
  const linhas = await pool.query<{
    ficha: string;
    ficha_id: string;
    acao: string;
    campo: string | null;
    valor_anterior: string | null;
    valor_novo: string | null;
  }>(
    `select ficha, ficha_id, acao, campo, valor_anterior, valor_novo
       from auditoria where autor_id = $1 order by acao`,
    [autorId],
  );
  return linhas.rows;
}

async function esperarRecusa(acao: () => Promise<unknown>, status: number, mensagem: string) {
  await assert.rejects(acao, (erro: unknown) => {
    const e = erro as { getStatus?: () => number; getResponse?: () => unknown };
    assert.equal(e.getStatus?.(), status);
    assert.deepEqual(e.getResponse?.(), { mensagem });
    return true;
  });
}

test("CA3: troca com sucesso em convite_pendente ativa a conta e grava as duas auditorias", async () => {
  const prof = await criarProfissional("convite_pendente");
  const fake = criarPortas({
    tokens: { t: identidadeDe(prof, "medicina") },
    contas: {
      [prof.sub]: {
        email: prof.email,
        nome: "Ana Souza",
        papeis: ["medicina"],
        senhaTemporaria: true,
      },
    },
  });

  const ctrl = new AtendimentoSenhaController(pool, fake.portas);
  assert.deepEqual(await ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }), { ok: true });

  assert.deepEqual(fake.senhasEnviadas, [{ sub: prof.sub, senha: "Definitiva123" }]);
  assert.equal(await lerSituacao(prof.usuarioId), "ativo");
  assert.deepEqual(await lerAuditoria(prof.usuarioId), [
    {
      ficha: "profissional",
      ficha_id: prof.fichaId,
      acao: "editar",
      campo: "situacao",
      valor_anterior: "convite_pendente",
      valor_novo: "ativo",
    },
    {
      ficha: "usuario",
      ficha_id: prof.usuarioId,
      acao: "trocar-senha",
      campo: null,
      valor_anterior: null,
      valor_novo: null,
    },
  ]);
});

test("CA3: resultado incerto desfaz a situação e grava só trocar-senha-incerta", async () => {
  const prof = await criarProfissional("convite_pendente");
  const fake = criarPortas({
    tokens: { t: identidadeDe(prof, "medicina") },
    contas: {
      [prof.sub]: {
        email: prof.email,
        nome: "Ana Souza",
        papeis: ["medicina"],
        senhaTemporaria: true,
      },
    },
    async definirSenhaDefinitiva() {
      throw new ErroHttp(502, "Não foi possível atualizar a senha.");
    },
  });

  const ctrl = new AtendimentoSenhaController(pool, fake.portas);
  await esperarRecusa(
    () => ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
    502,
    "Não foi possível atualizar a senha.",
  );

  assert.equal(fake.senhasEnviadas.length, 1);
  assert.equal(await lerSituacao(prof.usuarioId), "convite_pendente");
  const auditoria = await lerAuditoria(prof.usuarioId);
  assert.deepEqual(
    auditoria.map((linha) => [linha.ficha, linha.ficha_id, linha.acao]),
    [["usuario", prof.usuarioId, "trocar-senha-incerta"]],
  );
});

test("CA4: validar recusa profissional com papel cidadao na autenticação", async () => {
  const prof = await criarProfissional("ativo");
  const fake = criarPortas({
    tokens: { t: identidadeDe(prof, "cidadao") },
    contas: {
      [prof.sub]: {
        email: prof.email,
        nome: "Ana Souza",
        papeis: ["cidadao"],
        senhaTemporaria: false,
      },
    },
  });

  let status = 0;
  let corpo: unknown = null;
  await new ValidarController(pool, fake.portas).validar("Bearer t", {
    status(c) {
      status = c;
      return {
        json(b) {
          corpo = b;
        },
      };
    },
  });

  assert.equal(status, 403);
  assert.deepEqual(corpo, { erro: "sem_permissao", mensagem: "Sem permissão." });
});

const SALVAR_DEPOIS = "Não foi possível salvar agora. Tente de novo em instantes.";
const EM_ATUALIZACAO = "Esta conta está sendo atualizada. Tente de novo em instantes.";
const NAO_ATUALIZOU = "Não foi possível atualizar a senha.";
const JA_TROCADA = "A senha desta conta já foi trocada.";

type Prof = Awaited<ReturnType<typeof criarProfissional>>;

function contaDe(prof: Prof, papeis: string[], senhaTemporaria = true): UsuarioAdmin {
  return { email: prof.email, nome: "Ana Souza", papeis, senhaTemporaria };
}

function portasDe(
  prof: Prof,
  conta: UsuarioAdmin | (() => Promise<UsuarioAdmin>) = contaDe(prof, ["medicina"]),
  definirSenhaDefinitiva?: (id: string, senha: string) => Promise<void>,
) {
  return criarPortas({
    tokens: { t: identidadeDe(prof, "medicina") },
    contas: { [prof.sub]: conta },
    definirSenhaDefinitiva,
  });
}

function criarTrava() {
  let liberar!: () => void;
  const liberada = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  return { liberada, liberar };
}

async function comPrazo<T>(promessa: Promise<T>, oQue: string): Promise<T> {
  let relogio: NodeJS.Timeout | undefined;
  const prazo = new Promise<never>((_, reject) => {
    relogio = setTimeout(() => reject(new Error(`Demorou demais: ${oQue}`)), 10_000);
  });
  try {
    return await Promise.race([promessa, prazo]);
  } finally {
    clearTimeout(relogio);
  }
}

/** Pool que repassa tudo ao real, menos o que o caso troca. */
function embrulharPool(trocas: { query?: unknown; connect?: unknown }): Pool {
  return {
    query: (...args: unknown[]) => (pool.query as (...a: unknown[]) => unknown)(...args),
    connect: () => pool.connect(),
    ...trocas,
  } as unknown as Pool;
}

/** Conexões reais, menos na consulta que casa com `alvoSql`, que falha com `erro`. */
function poolComFalhaEm(alvoSql: RegExp, erro: Error): Pool {
  return embrulharPool({
    async connect() {
      const cliente = await pool.connect();
      return new Proxy(cliente, {
        get(alvo, chave) {
          if (chave === "query") {
            return (...args: unknown[]) =>
              alvoSql.test(String(args[0]))
                ? Promise.reject(erro)
                : (alvo.query as (...a: unknown[]) => unknown)(...args);
          }
          const valor = Reflect.get(alvo, chave) as unknown;
          return typeof valor === "function" ? valor.bind(alvo) : valor;
        },
      }) as PoolClient;
    },
  });
}

async function validar(portas: PortasAutenticacao) {
  const resposta: { status: number; corpo: unknown } = { status: 0, corpo: null };
  await new ValidarController(pool, portas).validar("Bearer t", {
    status(c) {
      resposta.status = c;
      return {
        json(b) {
          resposta.corpo = b;
        },
      };
    },
  });
  return resposta;
}

test("CA3: troca com sucesso em ativo grava só trocar-senha", async () => {
  const prof = await criarProfissional("ativo");
  const fake = portasDe(prof);

  const ctrl = new AtendimentoSenhaController(pool, fake.portas);
  assert.deepEqual(await ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }), { ok: true });

  assert.deepEqual(fake.senhasEnviadas, [{ sub: prof.sub, senha: "Definitiva123" }]);
  assert.equal(await lerSituacao(prof.usuarioId), "ativo");
  assert.deepEqual(
    (await lerAuditoria(prof.usuarioId)).map((linha) => linha.acao),
    ["trocar-senha"],
  );
});

test("CA3: senha nova de 8 e de 128 caracteres é aceita", async () => {
  for (const tamanho of [8, 128]) {
    const prof = await criarProfissional("ativo");
    const ctrl = new AtendimentoSenhaController(pool, portasDe(prof).portas);
    assert.deepEqual(await ctrl.trocar("Bearer t", { senhaNova: "a".repeat(tamanho) }), {
      ok: true,
    });
  }
});

test("CA3: senha repetida responde 400 e não muda a situação", async () => {
  const prof = await criarProfissional("convite_pendente");
  const mensagem = "A senha nova precisa ser diferente da temporária.";
  const fake = portasDe(prof, undefined, async () => {
    throw new ErroHttp(400, mensagem);
  });

  const ctrl = new AtendimentoSenhaController(pool, fake.portas);
  await esperarRecusa(() => ctrl.trocar("Bearer t", { senhaNova: "Temp12345" }), 400, mensagem);

  assert.equal(await lerSituacao(prof.usuarioId), "convite_pendente");
  assert.deepEqual(await lerAuditoria(prof.usuarioId), []);
});

test("CA3: recusas não chamam a autenticação para gravar nem mudam a situação", async (t) => {
  type Caso = {
    nome: string;
    situacao?: "ativo" | "convite_pendente" | "bloqueado";
    perfil?: { perfil: string; tipo: string };
    papeis?: string[];
    senhaTemporaria?: boolean;
    autorizacao?: string | null;
    senhaNova?: unknown;
    status: number;
    mensagem: string;
  };
  const tamanho = "A senha nova precisa ter de 8 a 128 caracteres.";
  const casos: Caso[] = [
    { nome: "sem token", autorizacao: null, status: 401, mensagem: "Sessão inválida." },
    {
      nome: "token desconhecido",
      autorizacao: "Bearer outro",
      status: 401,
      mensagem: "Sessão inválida.",
    },
    { nome: "conta cidadao", papeis: ["cidadao"], status: 403, mensagem: "Sem permissão." },
    {
      nome: "conta gestao com usuário admin",
      papeis: ["gestao"],
      perfil: { perfil: "admin", tipo: "administrador" },
      status: 403,
      mensagem: "Sem permissão.",
    },
    {
      nome: "conta enfermagem com usuário paciente",
      papeis: ["enfermagem"],
      perfil: { perfil: "paciente", tipo: "cidadao" },
      status: 403,
      mensagem: "Sem permissão.",
    },
    {
      nome: "conta bloqueada",
      situacao: "bloqueado",
      status: 403,
      mensagem: "Esta conta está inativa.",
    },
    { nome: "senha já trocada", senhaTemporaria: false, status: 403, mensagem: JA_TROCADA },
    { nome: "senha com 7", senhaNova: "a".repeat(7), status: 400, mensagem: tamanho },
    { nome: "senha com 129", senhaNova: "a".repeat(129), status: 400, mensagem: tamanho },
    { nome: "senha que não é texto", senhaNova: 12345678, status: 400, mensagem: tamanho },
  ];

  for (const caso of casos) {
    await t.test(caso.nome, async () => {
      const situacao = caso.situacao ?? "convite_pendente";
      const prof = await criarProfissional(situacao);
      if (caso.perfil) {
        await pool.query("delete from profissional where usuario_id = $1", [prof.usuarioId]);
        await pool.query(
          "update usuario set perfil = $2, tipo = $3, cliente_id = $4 where id = $1",
          [
            prof.usuarioId,
            caso.perfil.perfil,
            caso.perfil.tipo,
            caso.perfil.perfil === "admin" ? null : SEMENTE,
          ],
        );
      }
      const fake = portasDe(
        prof,
        contaDe(prof, caso.papeis ?? ["medicina"], caso.senhaTemporaria ?? true),
      );
      const ctrl = new AtendimentoSenhaController(pool, fake.portas);
      const autorizacao = caso.autorizacao === null ? undefined : (caso.autorizacao ?? "Bearer t");

      await esperarRecusa(
        () => ctrl.trocar(autorizacao, { senhaNova: caso.senhaNova ?? "Definitiva123" }),
        caso.status,
        caso.mensagem,
      );

      assert.deepEqual(fake.senhasEnviadas, []);
      assert.equal(await lerSituacao(prof.usuarioId), situacao);
      assert.deepEqual(await lerAuditoria(prof.usuarioId), []);
    });
  }
});

test("CA3: token de conta sem linha em usuario responde 401", async () => {
  const prof: Prof = {
    sub: `sub-sem-linha-${randomUUID()}`,
    usuarioId: randomUUID(),
    fichaId: randomUUID(),
    email: `sem-linha-${randomUUID()}@todasaude.local`,
  };
  const fake = portasDe(prof);
  const ctrl = new AtendimentoSenhaController(pool, fake.portas);
  await esperarRecusa(
    () => ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
    401,
    "Sessão inválida.",
  );
  assert.deepEqual(fake.senhasEnviadas, []);
});

test("CA3: dois envios simultâneos da mesma conta chamam a autenticação uma vez só", async () => {
  const prof = await criarProfissional("convite_pendente");
  const trava = criarTrava();
  const fake = portasDe(prof, undefined, () => trava.liberada);
  const ctrl = new AtendimentoSenhaController(pool, fake.portas);

  const envios = [
    ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
    ctrl.trocar("Bearer t", { senhaNova: "Definitiva456" }),
  ];
  const resultados = Promise.allSettled(envios);
  try {
    // O vencedor fica preso na trava, então quem termina primeiro é o recusado.
    await esperarRecusa(
      () => comPrazo(Promise.race(envios), "recusa do segundo envio"),
      409,
      EM_ATUALIZACAO,
    );
  } finally {
    trava.liberar();
  }

  const fim = await resultados;
  assert.deepEqual(fim.map((r) => r.status).sort(), ["fulfilled", "rejected"]);
  assert.equal(fake.senhasEnviadas.length, 1);
  assert.equal(await lerSituacao(prof.usuarioId), "ativo");
});

test("CA3: envio em sequência para na releitura feita com o lock", async () => {
  const prof = await criarProfissional("convite_pendente");
  let leituras = 0;
  const fake = portasDe(prof, async () => {
    leituras += 1;
    return contaDe(prof, ["medicina"], leituras === 1);
  });

  const ctrl = new AtendimentoSenhaController(pool, fake.portas);
  await esperarRecusa(
    () => ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
    403,
    JA_TROCADA,
  );

  assert.equal(leituras, 2);
  assert.deepEqual(fake.senhasEnviadas, []);
  assert.equal(await lerSituacao(prof.usuarioId), "convite_pendente");
});

test("CA3: erro ao ler a conta, antes ou depois do lock, responde 409 e libera a conexão", async () => {
  for (const leituraQueFalha of [1, 2]) {
    const prof = await criarProfissional("convite_pendente");
    let leituras = 0;
    const fake = portasDe(prof, async () => {
      leituras += 1;
      if (leituras === leituraQueFalha) {
        throw new ErroHttp(502, "Não foi possível confirmar o login.");
      }
      return contaDe(prof, ["medicina"]);
    });

    const ctrl = new AtendimentoSenhaController(pool, fake.portas);
    await esperarRecusa(
      () => ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
      409,
      SALVAR_DEPOIS,
    );

    assert.equal(leituras, leituraQueFalha);
    assert.deepEqual(fake.senhasEnviadas, []);
    assert.equal(pool.idleCount, pool.totalCount, "conexão presa no pool");
    assert.equal(await lerSituacao(prof.usuarioId), "convite_pendente");
    assert.deepEqual(await lerAuditoria(prof.usuarioId), []);
  }
});

test("CA3: commit que falha vira resultado incerto e descarta a conexão", async () => {
  const prof = await criarProfissional("convite_pendente");
  const fake = portasDe(prof);
  const liberacoes: unknown[] = [];
  const poolCommitFalha = embrulharPool({
    async connect() {
      const cliente = await pool.connect();
      return new Proxy(cliente, {
        get(alvo, chave) {
          if (chave === "query") {
            return (...args: unknown[]) =>
              args[0] === "commit"
                ? Promise.reject(new Error("falha simulada no commit"))
                : (alvo.query as (...a: unknown[]) => unknown)(...args);
          }
          if (chave === "release") {
            return (descartar?: boolean) => {
              liberacoes.push(descartar);
              alvo.release(descartar);
            };
          }
          const valor = Reflect.get(alvo, chave) as unknown;
          return typeof valor === "function" ? valor.bind(alvo) : valor;
        },
      }) as PoolClient;
    },
  });

  const ctrl = new AtendimentoSenhaController(poolCommitFalha, fake.portas);
  await esperarRecusa(
    () => ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
    502,
    NAO_ATUALIZOU,
  );

  assert.equal(fake.senhasEnviadas.length, 1);
  assert.deepEqual(liberacoes, [true]);
  // A conexão da troca foi descartada: estas leituras saem por outra.
  assert.equal(await lerSituacao(prof.usuarioId), "convite_pendente");
  assert.deepEqual(
    (await lerAuditoria(prof.usuarioId)).map((linha) => linha.acao),
    ["trocar-senha-incerta"],
  );
});

test("CA3: banco que falha antes da troca responde 409 sem enviar a senha", async (t) => {
  const falhar = () => Promise.reject(new Error("falha simulada do banco"));
  const casos: Array<[string, Pool]> = [
    ["pool.connect", embrulharPool({ connect: falhar })],
    ["leitura de usuario", embrulharPool({ query: falhar })],
  ];
  for (const [nome, poolFalha] of casos) {
    await t.test(nome, async () => {
      const prof = await criarProfissional("convite_pendente");
      const fake = portasDe(prof);
      const ctrl = new AtendimentoSenhaController(poolFalha, fake.portas);
      await esperarRecusa(
        () => ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
        409,
        SALVAR_DEPOIS,
      );
      assert.deepEqual(fake.senhasEnviadas, []);
      assert.equal(await lerSituacao(prof.usuarioId), "convite_pendente");
      assert.deepEqual(await lerAuditoria(prof.usuarioId), []);
    });
  }
});

test("CA3: erro de SQL dentro da transação responde 409, desfaz tudo e devolve a conexão", async (t) => {
  const casos: Array<[string, RegExp]> = [
    ["begin", /^begin/],
    ["lock da conta", /for update nowait/],
    ["update da situação", /^update usuario/],
    ["auditoria da situação", /insert into auditoria/],
  ];
  for (const [nome, alvoSql] of casos) {
    await t.test(nome, async () => {
      const prof = await criarProfissional("convite_pendente");
      const fake = portasDe(prof);
      const poolFalha = poolComFalhaEm(alvoSql, new Error("falha simulada do banco"));
      const ctrl = new AtendimentoSenhaController(poolFalha, fake.portas);
      await esperarRecusa(
        () => ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
        409,
        SALVAR_DEPOIS,
      );
      assert.deepEqual(fake.senhasEnviadas, []);
      assert.equal(pool.idleCount, pool.totalCount, "conexão presa no pool");
      assert.equal(await lerSituacao(prof.usuarioId), "convite_pendente");
      assert.deepEqual(await lerAuditoria(prof.usuarioId), []);
    });
  }
});

test("CA3: conexão que cai na releitura da conta responde 409 sem enviar a senha", async () => {
  const prof = await criarProfissional("ativo");
  let conexao: PoolClient | undefined;
  const poolObservado = embrulharPool({
    async connect() {
      conexao = await pool.connect();
      return conexao;
    },
  });
  let leituras = 0;
  const fake = portasDe(prof, async () => {
    leituras += 1;
    if (leituras === 2) {
      assert.ok(conexao);
      const { rows } = await conexao.query<{ pid: number }>("select pg_backend_pid() as pid");
      const queda = once(conexao, "error");
      await pool.query("select pg_terminate_backend($1)", [rows[0]?.pid]);
      await comPrazo(queda, "queda da conexão");
    }
    return contaDe(prof, ["medicina"]);
  });

  const ctrl = new AtendimentoSenhaController(poolObservado, fake.portas);
  await esperarRecusa(
    () => ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
    409,
    SALVAR_DEPOIS,
  );

  assert.equal(leituras, 2);
  assert.deepEqual(fake.senhasEnviadas, []);
  assert.equal(await lerSituacao(prof.usuarioId), "ativo");
  assert.deepEqual(await lerAuditoria(prof.usuarioId), []);
});

test("CA3: conta bloqueada entre a primeira leitura e o lock não troca a senha", async () => {
  const prof = await criarProfissional("ativo");
  const fake = portasDe(prof);
  const poolBloqueia = embrulharPool({
    async connect() {
      await pool.query("update usuario set situacao = 'bloqueado' where id = $1", [prof.usuarioId]);
      return pool.connect();
    },
  });
  const ctrl = new AtendimentoSenhaController(poolBloqueia, fake.portas);
  await esperarRecusa(
    () => ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
    403,
    "Esta conta está inativa.",
  );
  assert.deepEqual(fake.senhasEnviadas, []);
  assert.equal(await lerSituacao(prof.usuarioId), "bloqueado");
  assert.deepEqual(await lerAuditoria(prof.usuarioId), []);
});

test("CA3: a quarta troca simultânea é recusada sem abrir conexão", async () => {
  const trava = criarTrava();
  const todasPresas = criarTrava();
  let presas = 0;
  const presos = await Promise.all([1, 2, 3].map(() => criarProfissional("ativo")));
  const emCurso = presos.map((prof) => {
    const fake = portasDe(prof, undefined, () => {
      presas += 1;
      if (presas === 3) todasPresas.liberar();
      return trava.liberada;
    });
    return new AtendimentoSenhaController(pool, fake.portas).trocar("Bearer t", {
      senhaNova: "Definitiva123",
    });
  });
  const resultados = Promise.allSettled(emCurso);

  const prof = await criarProfissional("ativo");
  const fake = portasDe(prof);
  let conexoes = 0;
  const poolContado = embrulharPool({
    connect() {
      conexoes += 1;
      return pool.connect();
    },
  });
  const ctrl = new AtendimentoSenhaController(poolContado, fake.portas);

  try {
    await comPrazo(todasPresas.liberada, "três trocas presas");
    await esperarRecusa(
      () => ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
      409,
      "Muitas trocas de senha ao mesmo tempo. Tente de novo em instantes.",
    );
    assert.equal(conexoes, 0);
    assert.deepEqual(fake.senhasEnviadas, []);
  } finally {
    trava.liberar();
  }

  assert.deepEqual(
    (await resultados).map((r) => r.status),
    ["fulfilled", "fulfilled", "fulfilled"],
  );
  assert.deepEqual(await ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }), { ok: true });
  assert.equal(conexoes, 1);
});

test("CA3: falha na auditoria trocar-senha mantém 200 e loga a conta, sem a senha", async () => {
  const prof = await criarProfissional("ativo");
  const fake = portasDe(prof);
  const poolFalhaAuditoria = embrulharPool({
    query: (sql: unknown, ...resto: unknown[]) =>
      typeof sql === "string" && sql.includes("insert into auditoria")
        ? Promise.reject(new Error("falha simulada auditoria trocar-senha"))
        : (pool.query as (...a: unknown[]) => unknown)(sql, ...resto),
  });

  const linhas: string[] = [];
  const anotar = (mensagem: unknown) => {
    linhas.push(String(mensagem));
  };
  Logger.overrideLogger({ log: anotar, warn: anotar, error: anotar });
  try {
    const ctrl = new AtendimentoSenhaController(poolFalhaAuditoria, fake.portas);
    assert.deepEqual(await ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }), { ok: true });
  } finally {
    Logger.overrideLogger(true);
  }

  assert.deepEqual(linhas, [`Falha ao gravar auditoria trocar-senha conta_id=${prof.sub}`]);
  assert.deepEqual(await lerAuditoria(prof.usuarioId), []);
});

test("CA3: falha antes do envio loga etapa, conta e código, sem a senha nem a mensagem do erro", async (t) => {
  const erroDoBanco = Object.assign(new Error("detalhe com dado da ficha"), { code: "53300" });
  const falhar = () => Promise.reject(erroDoBanco);
  const contaIndisponivel = async () => {
    throw new ErroHttp(503, "Não foi possível confirmar o login.");
  };
  const casos: Array<[string, Pool, (() => Promise<UsuarioAdmin>) | undefined, string]> = [
    ["leitura do usuário", embrulharPool({ query: falhar }), undefined, "53300"],
    ["conexão", embrulharPool({ connect: falhar }), undefined, "53300"],
    ["transação", poolComFalhaEm(/^begin/, erroDoBanco), undefined, "53300"],
    ["leitura da conta", pool, contaIndisponivel, "503"],
  ];
  for (const [etapa, poolDoCaso, conta, codigo] of casos) {
    await t.test(etapa, async () => {
      const prof = await criarProfissional("ativo");
      const linhas: string[] = [];
      const anotar = (mensagem: unknown) => {
        linhas.push(String(mensagem));
      };
      Logger.overrideLogger({ log: anotar, warn: anotar, error: anotar });
      try {
        const ctrl = new AtendimentoSenhaController(poolDoCaso, portasDe(prof, conta).portas);
        await esperarRecusa(
          () => ctrl.trocar("Bearer t", { senhaNova: "Definitiva123" }),
          409,
          SALVAR_DEPOIS,
        );
      } finally {
        Logger.overrideLogger(true);
      }
      assert.deepEqual(linhas, [
        `Troca de senha não iniciada etapa=${etapa} conta_id=${prof.sub} codigo=${codigo}`,
      ]);
    });
  }
});

test("CA4: validar aceita profissional com papel odontologia", async () => {
  const prof = await criarProfissional("ativo");
  const { status, corpo } = await validar(
    portasDe(prof, contaDe(prof, ["odontologia"], false)).portas,
  );
  assert.equal(status, 200);
  assert.deepEqual(corpo, {
    usuarioId: prof.usuarioId,
    perfil: "profissional",
    situacao: "ativo",
    acoesRequeridas: [],
    clienteId: null,
    clienteNome: null,
  });
});

test("CA2: validar aceita convite_pendente com UPDATE_PASSWORD pendente", async () => {
  const prof = await criarProfissional("convite_pendente");
  const { status, corpo } = await validar(portasDe(prof).portas);
  assert.equal(status, 200);
  assert.deepEqual(corpo, {
    usuarioId: prof.usuarioId,
    perfil: "profissional",
    situacao: "convite_pendente",
    acoesRequeridas: ["UPDATE_PASSWORD"],
    clienteId: null,
    clienteNome: null,
  });
});

function lerFonte(arquivo: string): string {
  return readFileSync(path.join(raiz, "services/api/src", arquivo), "utf8");
}

function trecho(fonte: string, inicio: string, fim: string): string {
  const de = fonte.indexOf(inicio);
  assert.notEqual(de, -1, `trecho ausente: ${inicio}`);
  const ate = fonte.indexOf(fim, de + inicio.length);
  assert.notEqual(ate, -1, `fim de trecho ausente: ${fim}`);
  return fonte.slice(de, ate);
}

test("app.module registra AtendimentoSenhaController em PUT atendimento/senha", () => {
  assert.match(
    lerFonte("app.module.ts"),
    /controllers:\s*\[[^\]]*\bAtendimentoSenhaController\b[^\]]*\]/,
  );
  assert.ok(
    lerFonte("auth/atendimento-senha.controller.ts").includes('@Put("atendimento/senha")'),
  );
});

test("Timeout: só a troca do atendimento passa prazo à autenticação", () => {
  const autenticacao = lerFonte("auth/autenticacao.ts");
  const atendimento = lerFonte("auth/atendimento-senha.controller.ts");
  const comSinal = "AbortSignal.timeout(prazoMs)";

  assert.ok(
    trecho(
      autenticacao,
      "async definirSenhaDefinitiva(",
      "async lerAcoesRequeridas(",
    ).includes(comSinal),
  );
  assert.ok(trecho(autenticacao, "async function pedir", "\n}\n").includes(comSinal));
  assert.ok(!trecho(autenticacao, "async function enviar", "\n}\n").includes("AbortSignal"));

  assert.match(atendimento, /definirSenhaDefinitiva\([^)]*,\s*10_000\s*\)/);
  assert.equal(atendimento.match(/lerContaAutenticacao\([^)]*,\s*5_000\s*\)/g)?.length, 2);
  assert.match(
    lerFonte("auth/gestao-senha.controller.ts"),
    /definirSenhaDefinitiva\(\s*identidade\.sub,\s*senhaNova\s*\)/,
  );
});

test("Timeout: autenticação lenta vira 502 e o sinal só vai quando há prazo", async (t) => {
  const portas = portasDaAutenticacao({
    AUTENTICACAO_URL: "http://autenticacao.invalid",
    AUTENTICACAO_CHAVE: "chave-de-teste",
  });
  const definir = portas.definirSenhaDefinitiva;
  assert.ok(definir);
  const sinais: Array<AbortSignal | null | undefined> = [];

  async function comFetch(
    falso: (init: RequestInit | undefined) => Promise<Response>,
    acao: () => Promise<void>,
  ) {
    const original = globalThis.fetch;
    sinais.length = 0;
    globalThis.fetch = (_url, init) => {
      sinais.push(init?.signal);
      return falso(init);
    };
    try {
      await acao();
    } finally {
      globalThis.fetch = original;
    }
  }
  const estourar = () =>
    Promise.reject(new DOMException("The operation timed out.", "TimeoutError"));
  /** Só termina quando o sinal aborta; o relógio evita teste preso se ele não vier. */
  const nuncaResponder = (init: RequestInit | undefined) =>
    new Promise<Response>((_, reject) => {
      const relogio = setTimeout(() => reject(new Error("sinal não abortou")), 5_000);
      init?.signal?.addEventListener("abort", () => {
        clearTimeout(relogio);
        reject(init.signal?.reason);
      });
    });
  const recusa502 = (mensagem: string) => (erro: unknown) => {
    const e = erro as { status?: unknown; message?: unknown };
    assert.equal(e.status, 502);
    assert.equal(e.message, mensagem);
    return true;
  };
  const semLogin = recusa502("Não foi possível confirmar o login.");
  const semSenha = recusa502(NAO_ATUALIZOU);

  await t.test("fetch que estoura", () =>
    comFetch(estourar, async () => {
      await assert.rejects(portas.lerUsuario("sub", 5_000), semLogin);
      assert.equal(await portas.verificarToken("t"), null);
      await assert.rejects(definir("sub", "Definitiva123", 10_000), semSenha);
      assert.ok(sinais[0] instanceof AbortSignal);
      assert.equal(sinais[1], undefined);
      assert.ok(sinais[2] instanceof AbortSignal);
    }),
  );

  await t.test("autenticação que não responde é abortada no prazo", () =>
    comFetch(nuncaResponder, async () => {
      await assert.rejects(portas.lerUsuario("sub", 20), semLogin);
      await assert.rejects(definir("sub", "Definitiva123", 20), semSenha);
      assert.deepEqual(
        sinais.map((sinal) => sinal?.aborted),
        [true, true],
      );
    }),
  );

  await t.test("corpo que não chega", () =>
    comFetch(
      async () =>
        ({ ok: true, status: 200, json: () => estourar() }) as unknown as Response,
      async () => {
        await assert.rejects(portas.lerUsuario("sub", 5_000), semLogin);
      },
    ),
  );

  await t.test("sem prazo não há sinal", () =>
    comFetch(
      async () => Response.json({ papel: "medicina", senhaTemporaria: true }),
      async () => {
        await portas.lerUsuario("sub");
        await definir("sub", "Definitiva123");
        assert.deepEqual(sinais, [undefined, undefined]);
      },
    ),
  );
});
