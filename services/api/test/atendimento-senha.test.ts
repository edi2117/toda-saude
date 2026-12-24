import "reflect-metadata";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Pool } from "pg";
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
