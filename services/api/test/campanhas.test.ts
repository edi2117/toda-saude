import "reflect-metadata";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { test, before, after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NestFactory } from "@nestjs/core";
import { corpoCampanhaCriacao } from "../../../packages/contracts/src/campanha.ts";
import { ErroHttp } from "../src/auth/erro.ts";
import { lerEu } from "../src/eu.ts";
import { listarProfissionais } from "../src/profissionais/profissionais.service.ts";
import type { IdentidadeToken, PortasAutenticacao } from "../src/auth/portas.ts";
import type { PortasArquivo } from "../src/campanhas/arquivos.ts";
import {
  criarCampanha,
  lerImagemCampanha,
  listarCampanhas,
} from "../src/campanhas/campanhas.service.ts";
import { minioDaCampanha } from "../src/campanhas/minio.ts";
import { criarPool } from "../src/db/pool.ts";
import { migrar, registrada } from "../src/db/migrate.ts";
import { abrirBancoDescartavel } from "./banco-descartavel.ts";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SEMENTE = "95c1e000-0000-4000-8000-000000000095";

let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;
let pool: ReturnType<typeof criarPool>;
const criados: string[] = [];

const corpoBase = {
  titulo: "Campanha de exemplo",
  subtitulo: "Subtítulo da campanha",
  descricao: "Descrição da campanha de exemplo.",
  inicio: "2026-12-01",
  fim: "2026-12-31",
  exibirNaWeb: "false",
  clienteId: SEMENTE,
};

const tokens = new Map<string, IdentidadeToken>();
const portas: PortasAutenticacao = {
  async verificarToken(token) {
    return tokens.get(token) ?? null;
  },
  async lerUsuario(sub) {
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
    throw new Error("admin indisponível");
  },
  async criarUsuario() {
    throw new Error("não usado");
  },
  async apagarUsuario() {
    throw new Error("não usado");
  },
  async atualizarLogin() {
    throw new Error("não usado");
  },
  async definirSenhaTemporaria() {
    throw new Error("não usado");
  },
  async lerAcoesRequeridas() {
    return [];
  },
};

type ArquivoFalso = {
  arquivos: PortasArquivo;
  guardados: Map<string, { bytes: Buffer; tipo: string }>;
  guardadas: { chave: string; bytes: Buffer; tipo: string }[];
  apagadas: string[];
  falharGuardar: boolean;
  falharApagar: boolean;
  falharLer: boolean;
};

function arquivoFalso(): ArquivoFalso {
  const falso: ArquivoFalso = {
    guardados: new Map(),
    guardadas: [],
    apagadas: [],
    falharGuardar: false,
    falharApagar: false,
    falharLer: false,
    arquivos: {
      async guardar(entrada) {
        if (falso.falharGuardar) throw new Error("minio fora");
        falso.guardadas.push(entrada);
        falso.guardados.set(entrada.chave, { bytes: entrada.bytes, tipo: entrada.tipo });
      },
      async apagar(entrada) {
        falso.apagadas.push(entrada.chave);
        if (falso.falharApagar) throw new Error("falha ao apagar");
        falso.guardados.delete(entrada.chave);
      },
      async ler(entrada) {
        if (falso.falharLer) throw new Error("minio fora");
        const guardado = falso.guardados.get(entrada.chave);
        return guardado ? { bytes: guardado.bytes } : null;
      },
    },
  };
  return falso;
}

function deps(arquivos: ArquivoFalso, poolUsado: typeof pool = pool) {
  return { pool: poolUsado, portas, arquivos: arquivos.arquivos };
}

async function esperarErro(fn: () => Promise<unknown>): Promise<{ status: number; mensagem: string }> {
  try {
    await fn();
  } catch (erro) {
    if (erro instanceof ErroHttp) {
      return { status: erro.status, mensagem: erro.message };
    }
    throw erro;
  }
  assert.fail("esperava ErroHttp");
}

async function contarCampanhas() {
  const resposta = await pool.query("select count(*)::int as n from campanha");
  return Number(resposta.rows[0].n);
}

async function limparCampanhas(ids: string[]) {
  if (ids.length === 0) return;
  await pool.query(
    "delete from auditoria where ficha = 'campanha' and ficha_id = any($1::uuid[])",
    [ids],
  );
  await pool.query("delete from campanha where id = any($1::uuid[])", [ids]);
}

async function criarOk(
  arquivos: ArquivoFalso,
  campos: Record<string, unknown> = {},
  opcoes: { imagem?: Buffer & { mimetype?: string }; mimetype?: string; poolUsado?: typeof pool } = {},
) {
  const imagem = opcoes.imagem
    ? { buffer: opcoes.imagem, mimetype: opcoes.mimetype ?? "image/jpeg" }
    : undefined;
  const campanha = await criarCampanha(
    { autorizacao: "Bearer gestao", corpo: { ...corpoBase, ...campos }, imagem },
    deps(arquivos, opcoes.poolUsado ?? pool),
    corpoCampanhaCriacao,
  );
  criados.push(campanha.id);
  return campanha;
}

before(async () => {
  banco = await abrirBancoDescartavel("todasaude_cam96_");
  pool = criarPool(banco.url);
  await migrar(pool);
  const tabelas = await pool.query(
    `select to_regclass('public.schema_migracao') as migracao,
            to_regclass('public.usuario') as usuario`,
  );
  if (!tabelas.rows[0]?.migracao || !tabelas.rows[0]?.usuario) {
    throw new Error(
      "Pré-requisito ausente: schema_migracao/usuario. Aplique o card #24 (001_cadastro_acesso.sql) antes de rodar os testes da campanha.",
    );
  }
  tokens.set("gestao", {
    sub: "teste-campanha-gestao",
    email: "gestao.campanha@todasaude.local",
    name: "Gestão Campanha",
    papeis: ["gestao"],
  });
  tokens.set("medicina", {
    sub: "teste-campanha-medicina",
    email: "medico.campanha@todasaude.local",
    name: "Médico Campanha",
    papeis: ["medicina"],
  });
  tokens.set("gestao-bloqueada", {
    sub: "teste-campanha-bloqueado",
    email: "bloqueado.campanha@todasaude.local",
    name: "Gestão Bloqueada",
    papeis: ["gestao"],
  });
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, 'teste-campanha-gestao', 'gestao.campanha@todasaude.local', 'Gestão Campanha', 'administrador', 'ativo', 'admin', null)`,
    [randomUUID()],
  );
});

after(async () => {
  await limparCampanhas(criados.splice(0));
  await pool.query(
    "delete from auditoria where autor_id in (select id from usuario where conta_id like 'teste-campanha-%')",
  );
  await pool.query("delete from usuario where conta_id like 'teste-campanha-%'");
  await pool.end();
  if (banco) await banco.apagar();
});

test("salva sem imagem e a lista mostra o título", async () => {
  const arquivos = arquivoFalso();
  try {
    const campanha = await criarOk(arquivos, { titulo: "Campanha sem folder" });
    assert.equal(campanha.temImagem, false);
    assert.equal(campanha.exibirNaWeb, false);
    assert.equal(arquivos.guardadas.length, 0);

    const linha = await pool.query(
      "select imagem_chave, exibir_na_web from campanha where id = $1",
      [campanha.id],
    );
    assert.equal(linha.rows[0].imagem_chave, null);
    assert.equal(linha.rows[0].exibir_na_web, false);

    const lista = await listarCampanhas("Bearer gestao", deps(arquivos));
    const item = lista.find((c) => c.id === campanha.id) as unknown as Record<string, unknown>;
    assert.ok(item);
    assert.equal(item.titulo, "Campanha sem folder");
    assert.equal(item.subtitulo, corpoBase.subtitulo);
    assert.equal(item.inicio, corpoBase.inicio);
    assert.equal(item.fim, corpoBase.fim);
    assert.equal(item.descricao, corpoBase.descricao);
    assert.equal(item.exibirNaWeb, false);
    assert.equal(item.temImagem, false);
    assert.equal("imagem_chave" in item, false);
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("exibir na web sem imagem não grava", async () => {
  const arquivos = arquivoFalso();
  const antes = await contarCampanhas();
  try {
    const erro = await esperarErro(() =>
      criarCampanha(
        {
          autorizacao: "Bearer gestao",
          corpo: { ...corpoBase, exibirNaWeb: "true" },
        },
        deps(arquivos),
        corpoCampanhaCriacao,
      ),
    );
    assert.equal(erro.status, 400);
    assert.equal(erro.mensagem, "Para exibir na web, a imagem do folder é obrigatória.");
    assert.equal(arquivos.guardadas.length, 0);
    assert.equal(await contarCampanhas(), antes);
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("campo de texto vazio não grava", async () => {
  const arquivos = arquivoFalso();
  const antes = await contarCampanhas();
  try {
    const titulo = await esperarErro(() =>
      criarCampanha(
        { autorizacao: "Bearer gestao", corpo: { ...corpoBase, titulo: "   " } },
        deps(arquivos),
        corpoCampanhaCriacao,
      ),
    );
    assert.equal(titulo.status, 400);
    assert.equal(titulo.mensagem, "Preencha Título.");

    const descricao = await esperarErro(() =>
      criarCampanha(
        { autorizacao: "Bearer gestao", corpo: { ...corpoBase, descricao: "" } },
        deps(arquivos),
        corpoCampanhaCriacao,
      ),
    );
    assert.equal(descricao.status, 400);
    assert.equal(descricao.mensagem, "Preencha Descrição.");
    assert.equal(await contarCampanhas(), antes);
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("descrição de 4000 caracteres com quebras CRLF é normalizada e salva", async () => {
  const arquivos = arquivoFalso();
  const descricao = "a\n".repeat(1999) + "aa";
  const descricaoCrlf = descricao.replace(/\n/g, "\r\n");
  try {
    const campanha = await criarOk(arquivos, {
      titulo: "Campanha com quebras de linha",
      descricao: descricaoCrlf,
    });
    assert.equal(campanha.descricao, descricao);
    const linha = await pool.query("select descricao from campanha where id = $1", [campanha.id]);
    assert.equal(linha.rows[0].descricao, descricao);
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("texto longo recusa", () => {
  const titulo = corpoCampanhaCriacao.safeParse({ ...corpoBase, titulo: "a".repeat(121) });
  assert.equal(titulo.success, false);
  if (!titulo.success) {
    assert.equal(titulo.error.issues[0]?.message, "Título aceita no máximo 120 caracteres.");
  }
  const subtitulo = corpoCampanhaCriacao.safeParse({ ...corpoBase, subtitulo: "b".repeat(161) });
  assert.equal(subtitulo.success, false);
  if (!subtitulo.success) {
    assert.equal(subtitulo.error.issues[0]?.message, "Subtítulo aceita no máximo 160 caracteres.");
  }
});

test("fim no mesmo dia recusa e fim anterior recusa; início no passado salva", async () => {
  const arquivos = arquivoFalso();
  try {
    for (const fim of ["2026-12-01", "2026-11-30"]) {
      const erro = await esperarErro(() =>
        criarCampanha(
          { autorizacao: "Bearer gestao", corpo: { ...corpoBase, inicio: "2026-12-01", fim } },
          deps(arquivos),
          corpoCampanhaCriacao,
        ),
      );
      assert.equal(erro.status, 400, fim);
      assert.equal(erro.mensagem, "A data de fim tem que ser depois da data de início.");
    }

    const passado = await criarOk(arquivos, { inicio: "2020-01-01", fim: "2020-01-02" });
    assert.equal(passado.inicio, "2020-01-01");
    assert.equal(passado.fim, "2020-01-02");
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("data vazia e data inválida nomeiam o campo", async () => {
  const arquivos = arquivoFalso();
  const casos: [Record<string, string>, string][] = [
    [{ inicio: "" }, "Preencha Início."],
    [{ fim: "" }, "Preencha Fim."],
    [{ inicio: "2026-02-30" }, "Início inválido."],
    [{ fim: "30/02/2026" }, "Fim inválido."],
  ];
  for (const [campos, mensagem] of casos) {
    const erro = await esperarErro(() =>
      criarCampanha(
        { autorizacao: "Bearer gestao", corpo: { ...corpoBase, ...campos } },
        deps(arquivos),
        corpoCampanhaCriacao,
      ),
    );
    assert.equal(erro.status, 400, JSON.stringify(campos));
    assert.equal(erro.mensagem, mensagem);
  }
});

test("exibir na web ausente recusa", async () => {
  const arquivos = arquivoFalso();
  const { exibirNaWeb: _ignorado, ...semExibir } = corpoBase;
  const erro = await esperarErro(() =>
    criarCampanha(
      { autorizacao: "Bearer gestao", corpo: semExibir },
      deps(arquivos),
      corpoCampanhaCriacao,
    ),
  );
  assert.equal(erro.status, 400);
  assert.equal(erro.mensagem, "Informe se a campanha aparece na web.");
});

test("imagem grande demais recusa sem chamar o balde", async () => {
  const arquivos = arquivoFalso();
  const antes = await contarCampanhas();
  const bytes = Buffer.alloc(5_000_001, 0);
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  bytes[2] = 0xff;
  const erro = await esperarErro(() =>
    criarCampanha(
      { autorizacao: "Bearer gestao", corpo: { ...corpoBase, exibirNaWeb: "true" }, imagem: { buffer: bytes } },
      deps(arquivos),
      corpoCampanhaCriacao,
    ),
  );
  assert.equal(erro.status, 400);
  assert.equal(erro.mensagem, "A imagem aceita no máximo 5 MB.");
  assert.equal(arquivos.guardadas.length, 0);
  assert.equal(await contarCampanhas(), antes);
});

test("imagem que não é imagem recusa", async () => {
  const arquivos = arquivoFalso();
  const casos = [
    Buffer.alloc(0),
    Buffer.from([0x47, 0x49, 0x46, 0x38]),
    Buffer.from([0x89, 0x50, 0x4e, 0x47]),
  ];
  for (const bytes of casos) {
    const erro = await esperarErro(() =>
      criarCampanha(
        {
          autorizacao: "Bearer gestao",
          corpo: { ...corpoBase, exibirNaWeb: "true" },
          imagem: { buffer: bytes },
        },
        deps(arquivos),
        corpoCampanhaCriacao,
      ),
    );
    assert.equal(erro.status, 400);
    // A ordem do passo 4 da spec da API manda buffer vazio para a mensagem de tamanho.
    const esperada =
      bytes.length === 0
        ? "A imagem aceita no máximo 5 MB."
        : "A imagem tem que ser JPEG, PNG ou WebP.";
    assert.equal(erro.mensagem, esperada);
  }
  assert.equal(arquivos.guardadas.length, 0);
});

test("imagem válida grava a chave do tipo detectado", async () => {
  const arquivos = arquivoFalso();
  try {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const webp = Buffer.from([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x00,
    ]);
    const jpegGrande = Buffer.alloc(5_000_000, 0);
    jpegGrande[0] = 0xff;
    jpegGrande[1] = 0xd8;
    jpegGrande[2] = 0xff;

    const casos: { bytes: Buffer; ext: string; tipo: string; mimetype?: string }[] = [
      { bytes: jpeg, ext: "jpg", tipo: "image/jpeg" },
      { bytes: png, ext: "png", tipo: "image/png" },
      { bytes: webp, ext: "webp", tipo: "image/webp" },
      { bytes: jpegGrande, ext: "jpg", tipo: "image/jpeg" },
      { bytes: jpeg, ext: "jpg", tipo: "image/jpeg", mimetype: "image/png" },
    ];

    for (const caso of casos) {
      const imagem = Object.assign(caso.bytes, { mimetype: caso.mimetype ?? caso.tipo });
      const campanha = await criarOk(
        arquivos,
        { exibirNaWeb: "true" },
        { imagem: imagem as unknown as Buffer },
      );
      const ultima = arquivos.guardadas.at(-1);
      assert.ok(ultima, caso.ext);
      assert.equal(ultima.chave.startsWith(`campanha/${campanha.id}/`), true);
      assert.equal(ultima.chave.endsWith(`.${caso.ext}`), true);
      assert.equal(ultima.tipo, caso.tipo);
      assert.equal(ultima.bytes.length, caso.bytes.length);
      const guardado = arquivos.guardados.get(ultima.chave);
      assert.equal(guardado?.tipo, caso.tipo);
      const linha = await pool.query("select imagem_chave from campanha where id = $1", [campanha.id]);
      assert.equal(linha.rows[0].imagem_chave, ultima.chave);
    }
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("imagem com exibir desmarcado grava", async () => {
  const arquivos = arquivoFalso();
  try {
    const campanha = await criarOk(
      arquivos,
      { exibirNaWeb: "false" },
      { imagem: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
    );
    assert.equal(arquivos.guardadas.length, 1);
    assert.equal(campanha.exibirNaWeb, false);
    assert.equal(campanha.temImagem, true);
    const linha = await pool.query("select exibir_na_web from campanha where id = $1", [campanha.id]);
    assert.equal(linha.rows[0].exibir_na_web, false);
    const lista = await listarCampanhas("Bearer gestao", deps(arquivos));
    const item = lista.find((c) => c.id === campanha.id);
    assert.equal(item?.temImagem, true);
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("minio fora não grava", async () => {
  const arquivos = arquivoFalso();
  arquivos.falharGuardar = true;
  const antes = await contarCampanhas();
  const erro = await esperarErro(() =>
    criarCampanha(
      {
        autorizacao: "Bearer gestao",
        corpo: { ...corpoBase, exibirNaWeb: "true" },
        imagem: { buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
      },
      deps(arquivos),
      corpoCampanhaCriacao,
    ),
  );
  assert.equal(erro.status, 503);
  assert.equal(erro.mensagem, "Não foi possível guardar a imagem.");
  assert.equal(arquivos.guardadas.length, 0);
  assert.equal(arquivos.apagadas.length, 1);
  assert.equal(arquivos.apagadas[0].startsWith("campanha/"), true);
  assert.equal(await contarCampanhas(), antes);
});

test("connect falho depois do upload apaga a imagem e responde 503", async () => {
  const arquivos = arquivoFalso();
  const poolSemConexao = {
    query: (...args: unknown[]) => (pool.query as (...a: unknown[]) => unknown)(...args),
    connect: async () => {
      throw new Error("sem conexão");
    },
  } as unknown as typeof pool;

  const antes = await contarCampanhas();
  const erro = await esperarErro(() =>
    criarCampanha(
      {
        autorizacao: "Bearer gestao",
        corpo: { ...corpoBase, titulo: "Campanha sem banco", exibirNaWeb: "true" },
        imagem: { buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
      },
      deps(arquivos, poolSemConexao),
      corpoCampanhaCriacao,
    ),
  );
  assert.equal(erro.status, 503);
  assert.equal(erro.mensagem, "Não foi possível cadastrar a campanha.");
  assert.equal(arquivos.guardadas.length, 1);
  assert.deepEqual(arquivos.apagadas, [arquivos.guardadas[0].chave]);
  assert.equal(await contarCampanhas(), antes);
});

test("commit falho apaga o objeto", async () => {
  const arquivos = arquivoFalso();
  const poolComFalha = {
    query: (...args: unknown[]) => (pool.query as (...a: unknown[]) => unknown)(...args),
    connect: async () => {
      const cliente = await pool.connect();
      return {
        query: async (sql: string, params?: unknown[]) => {
          if (sql.includes("insert into campanha")) throw new Error("falha de banco");
          return cliente.query(sql, params);
        },
        release: () => cliente.release(),
      };
    },
  } as unknown as typeof pool;

  const antesCampanhas = await contarCampanhas();
  const antesAuditoria = await pool.query(
    "select count(*)::int as n from auditoria where ficha = 'campanha'",
  );
  const erro = await esperarErro(() =>
    criarCampanha(
      {
        autorizacao: "Bearer gestao",
        corpo: { ...corpoBase, titulo: "Campanha que não commita", exibirNaWeb: "true" },
        imagem: { buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
      },
      deps(arquivos, poolComFalha),
      corpoCampanhaCriacao,
    ),
  );
  assert.equal(erro.status, 503);
  assert.equal(erro.mensagem, "Não foi possível cadastrar a campanha.");
  assert.equal(arquivos.guardadas.length, 1);
  assert.deepEqual(arquivos.apagadas, [arquivos.guardadas[0].chave]);
  assert.equal(await contarCampanhas(), antesCampanhas);
  const depoisAuditoria = await pool.query(
    "select count(*)::int as n from auditoria where ficha = 'campanha'",
  );
  assert.equal(Number(depoisAuditoria.rows[0].n), Number(antesAuditoria.rows[0].n));

  arquivos.falharApagar = true;
  const erroAoSair = await esperarErro(() =>
    criarCampanha(
      {
        autorizacao: "Bearer gestao",
        corpo: { ...corpoBase, titulo: "Campanha que não commita 2", exibirNaWeb: "true" },
        imagem: { buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
      },
      deps(arquivos, poolComFalha),
      corpoCampanhaCriacao,
    ),
  );
  assert.equal(erroAoSair.status, 503);
  assert.equal(erroAoSair.mensagem, "Não foi possível cadastrar a campanha.");
  assert.equal(arquivos.apagadas.length, 2);
  assert.equal(await contarCampanhas(), antesCampanhas);
});

test("falha ao gravar auditoria desfaz campanha e apaga objeto", async () => {
  const arquivos = arquivoFalso();
  const poolComFalhaNaAuditoria = {
    query: (...args: unknown[]) => (pool.query as (...a: unknown[]) => unknown)(...args),
    connect: async () => {
      const cliente = await pool.connect();
      return {
        query: async (sql: string, params?: unknown[]) => {
          if (sql.includes("insert into auditoria")) throw new Error("falha na auditoria");
          return cliente.query(sql, params);
        },
        release: () => cliente.release(),
      };
    },
  } as unknown as typeof pool;

  const titulo = "Campanha sem auditoria";
  const antesCampanhas = await contarCampanhas();
  const antesAuditoria = await pool.query(
    "select count(*)::int as n from auditoria where ficha = 'campanha'",
  );
  try {
    const erro = await esperarErro(() =>
      criarCampanha(
        {
          autorizacao: "Bearer gestao",
          corpo: { ...corpoBase, titulo, exibirNaWeb: "true" },
          imagem: { buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
        },
        deps(arquivos, poolComFalhaNaAuditoria),
        corpoCampanhaCriacao,
      ),
    );
    assert.equal(erro.status, 503);
    assert.equal(erro.mensagem, "Não foi possível cadastrar a campanha.");
    assert.equal(arquivos.guardadas.length, 1);
    assert.deepEqual(arquivos.apagadas, [arquivos.guardadas[0].chave]);
    assert.equal(await contarCampanhas(), antesCampanhas);
    const linha = await pool.query("select id from campanha where titulo = $1", [titulo]);
    assert.equal(linha.rowCount, 0);
    const depoisAuditoria = await pool.query(
      "select count(*)::int as n from auditoria where ficha = 'campanha'",
    );
    assert.equal(Number(depoisAuditoria.rows[0].n), Number(antesAuditoria.rows[0].n));
  } finally {
    const linha = await pool.query("select id from campanha where titulo = $1", [titulo]);
    await limparCampanhas(linha.rows.map((r) => r.id));
  }
});

test("commit com erro sem linha grava apaga o objeto", async () => {
  const arquivos = arquivoFalso();
  const poolComFalhaNoCommit = {
    query: (...args: unknown[]) => (pool.query as (...a: unknown[]) => unknown)(...args),
    connect: async () => {
      const cliente = await pool.connect();
      return {
        query: async (sql: string, params?: unknown[]) => {
          if (sql === "commit") throw new Error("falha no commit");
          return cliente.query(sql, params);
        },
        release: () => cliente.release(),
      };
    },
  } as unknown as typeof pool;

  const antes = await contarCampanhas();
  const erro = await esperarErro(() =>
    criarCampanha(
      {
        autorizacao: "Bearer gestao",
        corpo: { ...corpoBase, titulo: "Campanha sem commit", exibirNaWeb: "true" },
        imagem: { buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
      },
      deps(arquivos, poolComFalhaNoCommit),
      corpoCampanhaCriacao,
    ),
  );
  assert.equal(erro.status, 503);
  assert.equal(erro.mensagem, "Não foi possível cadastrar a campanha.");
  assert.equal(arquivos.guardadas.length, 1);
  assert.deepEqual(arquivos.apagadas, [arquivos.guardadas[0].chave]);
  assert.equal(await contarCampanhas(), antes);
});

test("commit com erro depois de gravar devolve a campanha e mantém o objeto", async () => {
  const arquivos = arquivoFalso();
  const poolComCommitIncerto = {
    query: (...args: unknown[]) => (pool.query as (...a: unknown[]) => unknown)(...args),
    connect: async () => {
      const cliente = await pool.connect();
      return {
        query: async (sql: string, params?: unknown[]) => {
          const resultado = await cliente.query(sql, params);
          if (sql === "commit") throw new Error("resposta perdida");
          return resultado;
        },
        release: () => cliente.release(),
      };
    },
  } as unknown as typeof pool;

  const titulo = "Campanha commit incerto";
  try {
    const campanha = await criarCampanha(
      {
        autorizacao: "Bearer gestao",
        corpo: { ...corpoBase, titulo, exibirNaWeb: "true" },
        imagem: { buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
      },
      deps(arquivos, poolComCommitIncerto),
      corpoCampanhaCriacao,
    );
    criados.push(campanha.id);
    assert.equal(campanha.titulo, titulo);
    assert.equal(campanha.exibirNaWeb, true);
    assert.equal(campanha.temImagem, true);
    assert.equal(arquivos.guardadas.length, 1);
    assert.deepEqual(arquivos.apagadas, []);
    const linha = await pool.query(
      "select id, imagem_chave from campanha where titulo = $1",
      [titulo],
    );
    assert.equal(linha.rowCount, 1);
    assert.equal(linha.rows[0].imagem_chave, arquivos.guardadas[0].chave);
  } finally {
    const linha = await pool.query("select id from campanha where titulo = $1", [titulo]);
    await limparCampanhas(linha.rows.map((r) => r.id));
  }
});

test("commit incerto sem imagem devolve a campanha", async () => {
  const arquivos = arquivoFalso();
  const poolComCommitIncerto = {
    query: (...args: unknown[]) => (pool.query as (...a: unknown[]) => unknown)(...args),
    connect: async () => {
      const cliente = await pool.connect();
      return {
        query: async (sql: string, params?: unknown[]) => {
          const resultado = await cliente.query(sql, params);
          if (sql === "commit") throw new Error("resposta perdida");
          return resultado;
        },
        release: () => cliente.release(),
      };
    },
  } as unknown as typeof pool;

  const titulo = "Campanha sem imagem commit incerto";
  try {
    const campanha = await criarCampanha(
      {
        autorizacao: "Bearer gestao",
        corpo: { ...corpoBase, titulo },
      },
      deps(arquivos, poolComCommitIncerto),
      corpoCampanhaCriacao,
    );
    criados.push(campanha.id);
    assert.equal(campanha.titulo, titulo);
    assert.equal(campanha.exibirNaWeb, false);
    assert.equal(campanha.temImagem, false);
    const linha = await pool.query("select id from campanha where titulo = $1", [titulo]);
    assert.equal(linha.rowCount, 1);
  } finally {
    const linha = await pool.query("select id from campanha where titulo = $1", [titulo]);
    await limparCampanhas(linha.rows.map((r) => r.id));
  }
});

test("consulta incerta depois do commit mantém o objeto", async () => {
  const arquivos = arquivoFalso();
  const poolSemConsulta = {
    query: async (sql: string, params?: unknown[]) => {
      if (sql.includes("from campanha")) throw new Error("consulta indisponível");
      return pool.query(sql, params);
    },
    connect: async () => {
      const cliente = await pool.connect();
      return {
        query: async (sql: string, params?: unknown[]) => {
          if (sql === "commit") throw new Error("falha no commit");
          return cliente.query(sql, params);
        },
        release: () => cliente.release(),
      };
    },
  } as unknown as typeof pool;

  const antes = await contarCampanhas();
  const erro = await esperarErro(() =>
    criarCampanha(
      {
        autorizacao: "Bearer gestao",
        corpo: { ...corpoBase, titulo: "Campanha consulta incerta", exibirNaWeb: "true" },
        imagem: { buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
      },
      deps(arquivos, poolSemConsulta),
      corpoCampanhaCriacao,
    ),
  );
  assert.equal(erro.status, 503);
  assert.equal(arquivos.guardadas.length, 1);
  assert.deepEqual(arquivos.apagadas, []);
  assert.equal(await contarCampanhas(), antes);
});

test("outro papel não cadastra e não lista", async () => {
  const arquivos = arquivoFalso();
  const antes = await contarCampanhas();
  const cadastro = await esperarErro(() =>
    criarCampanha(
      {
        autorizacao: "Bearer medicina",
        corpo: { ...corpoBase, exibirNaWeb: "true" },
        imagem: { buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
      },
      deps(arquivos),
      corpoCampanhaCriacao,
    ),
  );
  assert.equal(cadastro.status, 403);
  assert.equal(cadastro.mensagem, "Sem permissão para cadastrar campanha.");
  assert.equal(arquivos.guardadas.length, 0);
  assert.equal(await contarCampanhas(), antes);

  const lista = await esperarErro(() => listarCampanhas("Bearer medicina", deps(arquivos)));
  assert.equal(lista.status, 403);
  assert.equal(lista.mensagem, "Sem permissão para cadastrar campanha.");
});

test("usuário bloqueado não acessa campanhas, profissionais nem /eu", async () => {
  const arquivos = arquivoFalso();
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, $4, 'administrador', 'bloqueado', 'admin', null)
     on conflict (conta_id) do update set situacao = 'bloqueado'`,
    [
      randomUUID(),
      "teste-campanha-bloqueado",
      "bloqueado.campanha@todasaude.local",
      "Gestão Bloqueada",
    ],
  );
  const antes = await contarCampanhas();
  const cadastro = await esperarErro(() =>
    criarCampanha(
      {
        autorizacao: "Bearer gestao-bloqueada",
        corpo: { ...corpoBase, exibirNaWeb: "true" },
        imagem: { buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
      },
      deps(arquivos),
      corpoCampanhaCriacao,
    ),
  );
  assert.equal(cadastro.status, 403);
  assert.equal(cadastro.mensagem, "Esta conta está inativa.");
  assert.equal(arquivos.guardadas.length, 0);
  assert.equal(await contarCampanhas(), antes);

  const lista = await esperarErro(() => listarCampanhas("Bearer gestao-bloqueada", deps(arquivos)));
  assert.equal(lista.status, 403);
  assert.equal(lista.mensagem, "Esta conta está inativa.");

  const profissionais = await esperarErro(() =>
    listarProfissionais("Bearer gestao-bloqueada", deps(arquivos)),
  );
  assert.equal(profissionais.status, 403);
  assert.equal(profissionais.mensagem, "Esta conta está inativa.");

  const eu = await esperarErro(() => lerEu("Bearer gestao-bloqueada", deps(arquivos)));
  assert.equal(eu.status, 403);
  assert.equal(eu.mensagem, "Esta conta está inativa.");
});

test("sem token não cadastra e não lista", async () => {
  const arquivos = arquivoFalso();
  const cadastro = await esperarErro(() =>
    criarCampanha(
      {
        corpo: { ...corpoBase, exibirNaWeb: "true" },
        imagem: { buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) },
      },
      deps(arquivos),
      corpoCampanhaCriacao,
    ),
  );
  assert.equal(cadastro.status, 401);
  assert.equal(cadastro.mensagem, "Sessão inválida.");
  assert.equal(arquivos.guardadas.length, 0);

  const lista = await esperarErro(() => listarCampanhas(undefined, deps(arquivos)));
  assert.equal(lista.status, 401);
  assert.equal(lista.mensagem, "Sessão inválida.");
});

test("auditoria nasce na mesma transação", async () => {
  const arquivos = arquivoFalso();
  try {
    const campanha = await criarOk(arquivos, { titulo: "Campanha auditada" });
    const auditoria = await pool.query(
      `select acao, campo, valor_anterior, valor_novo, autor_id, ficha
       from auditoria where ficha = 'campanha' and ficha_id = $1`,
      [campanha.id],
    );
    assert.equal(auditoria.rowCount, 1);
    assert.equal(auditoria.rows[0].acao, "criar");
    assert.equal(auditoria.rows[0].campo, null);
    assert.equal(auditoria.rows[0].valor_anterior, null);
    assert.equal(auditoria.rows[0].valor_novo, null);
    const autor = await pool.query("select id from usuario where conta_id = 'teste-campanha-gestao'");
    assert.equal(auditoria.rows[0].autor_id, autor.rows[0].id);
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("migrar duas vezes não reaplica o 001", async () => {
  const antes = await pool.query(
    `select
       (select count(*)::int from cbo) as cbos,
       (select count(*)::int from profissional) as profissionais,
       (select count(*)::int from schema_migracao) as migracoes`,
  );
  await migrar(pool);
  const depois = await pool.query(
    `select
       (select count(*)::int from cbo) as cbos,
       (select count(*)::int from profissional) as profissionais,
       (select count(*)::int from schema_migracao) as migracoes`,
  );
  assert.deepEqual(depois.rows[0], antes.rows[0]);
  const nomes = await pool.query(
    "select nome, count(*)::int as n from schema_migracao group by nome having count(*) > 1",
  );
  assert.equal(nomes.rowCount, 0);
  const duplicados = await pool.query(
    "select count(*)::int as n from (select distinct nome from schema_migracao) d",
  );
  assert.equal(Number(duplicados.rows[0].n), Number(depois.rows[0].migracoes));
  const versoes = await pool.query(
    "select count(*)::int as n from schema_migracao where nome in ('001_profissional.sql', '004_campanha.sql')",
  );
  assert.equal(Number(versoes.rows[0].n), 2);
  assert.equal(await registrada(pool, "002_profissional_ficha.sql"), true);
  assert.equal(await registrada(pool, "004_campanha.sql"), true);
  assert.equal(await registrada(pool, "999_inexistente.sql"), false);
});

test("migrar ignora arquivo .down.sql no diretório", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "campanha-migrar-"));
  const dirDb = path.join(base, "db");
  const dirMigrations = path.join(base, "migrations");
  mkdirSync(dirDb, { recursive: true });
  mkdirSync(dirMigrations, { recursive: true });
  copyFileSync(path.join(raiz, "services/api/db/001_profissional.sql"), path.join(dirDb, "001_profissional.sql"));
  copyFileSync(path.join(raiz, "services/api/db/004_campanha.sql"), path.join(dirDb, "004_campanha.sql"));
  copyFileSync(
    path.join(raiz, "services/api/migrations/001_cadastro_acesso.sql"),
    path.join(dirMigrations, "001_cadastro_acesso.sql"),
  );
  writeFileSync(
    path.join(dirDb, "005_falso.down.sql"),
    "create table if not exists migracao_down_nao_deveria_rodar (id int);",
  );
  try {
    await migrar(pool, base);
    const existe = await pool.query(
      "select to_regclass('public.migracao_down_nao_deveria_rodar') as t",
    );
    assert.equal(existe.rows[0].t, null);
  } finally {
    await pool.query("drop table if exists migracao_down_nao_deveria_rodar");
    rmSync(base, { recursive: true, force: true });
  }
});

test("adaptador recusa chave fora de campanha/", async () => {
  const vistos: { metodo?: string; url?: string }[] = [];
  const servidor: Server = createServer(async (req, res) => {
    for await (const _ of req) {
      // consome o corpo
    }
    vistos.push({ metodo: req.method, url: req.url });
    res.writeHead(200, { etag: '"abc123"' });
    res.end();
  });
  await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", () => resolve()));
  const endereco = servidor.address();
  if (!endereco || typeof endereco === "string") throw new Error("sem porta");
  const antes = {
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    S3_ACCESS_KEY: process.env.S3_ACCESS_KEY,
    S3_SECRET_KEY: process.env.S3_SECRET_KEY,
  };
  process.env.S3_ENDPOINT = `http://127.0.0.1:${endereco.port}`;
  process.env.S3_ACCESS_KEY = "teste";
  process.env.S3_SECRET_KEY = "teste";
  try {
    const adaptador = minioDaCampanha();
    await assert.rejects(
      () =>
        adaptador.guardar({
          chave: "planos-de-parto/x.pdf",
          bytes: Buffer.from("x"),
          tipo: "application/pdf",
        }),
      /fora do prefixo campanha/,
    );
    await assert.rejects(
      () => adaptador.apagar({ chave: "anexos/x.pdf" }),
      /fora do prefixo campanha/,
    );
    assert.equal(vistos.length, 0);

    await adaptador.guardar({
      chave: `campanha/${randomUUID()}/a.jpg`,
      bytes: Buffer.from([0xff, 0xd8, 0xff]),
      tipo: "image/jpeg",
    });
    assert.equal(vistos.length, 1);
    assert.equal(vistos[0].metodo, "PUT");
    assert.equal(vistos[0].url?.startsWith("/fotos/campanha/"), true);
  } finally {
    for (const [chave, valor] of Object.entries(antes)) {
      if (valor === undefined) delete process.env[chave];
      else process.env[chave] = valor;
    }
    await new Promise<void>((resolve) => servidor.close(() => resolve()));
  }
});

test("adaptador ler devolve os bytes, null para objeto ausente e recusa chave fora de campanha/", async () => {
  const presente = `campanha/${randomUUID()}/a.png`;
  const ausente = `campanha/${randomUUID()}/b.png`;
  const conteudo = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]);
  const vistos: { metodo?: string; url?: string }[] = [];
  const servidor: Server = createServer((req, res) => {
    vistos.push({ metodo: req.method, url: req.url });
    if (req.url?.split("?")[0] === `/fotos/${presente}`) {
      res.writeHead(200, { "content-type": "image/png", "content-length": conteudo.length });
      res.end(conteudo);
      return;
    }
    const corpo =
      '<?xml version="1.0" encoding="UTF-8"?><Error><Code>NoSuchKey</Code><Message>The specified key does not exist.</Message></Error>';
    res.writeHead(404, { "content-type": "application/xml", "content-length": Buffer.byteLength(corpo) });
    res.end(corpo);
  });
  await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", () => resolve()));
  const endereco = servidor.address();
  if (!endereco || typeof endereco === "string") throw new Error("sem porta");
  const antes = {
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    S3_ACCESS_KEY: process.env.S3_ACCESS_KEY,
    S3_SECRET_KEY: process.env.S3_SECRET_KEY,
  };
  process.env.S3_ENDPOINT = `http://127.0.0.1:${endereco.port}`;
  process.env.S3_ACCESS_KEY = "teste";
  process.env.S3_SECRET_KEY = "teste";
  try {
    const adaptador = minioDaCampanha();
    const lido = await adaptador.ler({ chave: presente });
    assert.deepEqual(lido?.bytes, conteudo);
    assert.equal(await adaptador.ler({ chave: ausente }), null);
    assert.equal(vistos.length, 2);
    assert.equal(vistos[0].metodo, "GET");

    await assert.rejects(
      () => adaptador.ler({ chave: "anexos/x.pdf" }),
      /fora do prefixo campanha/,
    );
    assert.equal(vistos.length, 2);
  } finally {
    for (const [chave, valor] of Object.entries(antes)) {
      if (valor === undefined) delete process.env[chave];
      else process.env[chave] = valor;
    }
    await new Promise<void>((resolve) => servidor.close(() => resolve()));
  }
});

test("MinIO que não responde expira em vez de prender o pedido", async () => {
  const servidor: Server = createServer(() => {
    // nunca responde
  });
  await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", () => resolve()));
  const endereco = servidor.address();
  if (!endereco || typeof endereco === "string") throw new Error("sem porta");
  const antes = {
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    S3_ACCESS_KEY: process.env.S3_ACCESS_KEY,
    S3_SECRET_KEY: process.env.S3_SECRET_KEY,
  };
  process.env.S3_ENDPOINT = `http://127.0.0.1:${endereco.port}`;
  process.env.S3_ACCESS_KEY = "teste";
  process.env.S3_SECRET_KEY = "teste";
  try {
    const adaptador = minioDaCampanha();
    const inicio = Date.now();
    await assert.rejects(
      () =>
        adaptador.guardar({
          chave: `campanha/${randomUUID()}/a.jpg`,
          bytes: Buffer.from([0xff, 0xd8, 0xff]),
          tipo: "image/jpeg",
        }),
      /timeout|timed out/i,
    );
    const decorrido = Date.now() - inicio;
    assert.ok(decorrido >= 14_000, `expirou cedo demais: ${decorrido}ms`);
    assert.ok(decorrido < 20_000, `demorou demais: ${decorrido}ms`);
  } finally {
    for (const [chave, valor] of Object.entries(antes)) {
      if (valor === undefined) delete process.env[chave];
      else process.env[chave] = valor;
    }
    servidor.closeAllConnections();
    await new Promise<void>((resolve) => servidor.close(() => resolve()));
  }
});

type ModuloNest = {
  AppModule: {
    register(opcoes: {
      pool: typeof pool;
      portas: PortasAutenticacao;
      arquivos: PortasArquivo;
    }): unknown;
  };
};

function saidaDoServidorDeTeste() {
  return path.join(raiz, "services/api", `.campanhas-test-${process.pid}`);
}

async function carregarModuloNest(): Promise<ModuloNest> {
  const tsc = path.join(raiz, "services/api/node_modules/typescript/bin/tsc");
  if (!existsSync(tsc)) throw new Error("typescript não encontrado para subir o servidor Nest");
  const saida = saidaDoServidorDeTeste();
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
  if (!AppModule) throw new Error("AppModule não exportado pelo build de teste");
  return { AppModule };
}

async function subirNest(arquivos: ArquivoFalso) {
  const { AppModule } = await carregarModuloNest();
  const app = await NestFactory.create(
    AppModule.register({
      pool,
      portas,
      arquivos: arquivos.arquivos,
      arquivosUnidade: arquivos.arquivos,
      arquivosProfissional: arquivos.arquivos,
      arquivosPaciente: arquivos.arquivos,
      arquivosCliente: arquivos.arquivos,
    }) as never,
    { logger: false },
  );
  await app.listen(0, "127.0.0.1");
  return { app, url: await app.getUrl() };
}

async function enviarMultipart(
  url: string,
  token: string | null,
  opcoes: { bytes?: Buffer; nomeCampo?: string; tipo?: string; campos?: Record<string, string> } = {},
) {
  const formulario = new FormData();
  for (const [chave, valor] of Object.entries(opcoes.campos ?? corpoBase)) {
    formulario.set(chave, valor);
  }
  if (opcoes.bytes) {
    formulario.set(
      opcoes.nomeCampo ?? "imagem",
      new Blob([opcoes.bytes], { type: opcoes.tipo ?? "image/jpeg" }),
      "folder.jpg",
    );
  }
  const resposta = await fetch(`${url}/campanhas`, {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : undefined,
    body: formulario,
  });
  return { status: resposta.status, corpo: (await resposta.json()) as unknown };
}

test("sem token e com 5000001 bytes responde 401; 5000001 bytes com token responde 400; campo errado responde 400", async () => {
  const arquivos = arquivoFalso();
  const { app, url } = await subirNest(arquivos);
  const grande = Buffer.alloc(5_000_001, 0);
  grande[0] = 0xff;
  grande[1] = 0xd8;
  grande[2] = 0xff;
  const antes = await contarCampanhas();
  try {
    const semToken = await enviarMultipart(url, null, { bytes: grande, campos: { ...corpoBase, exibirNaWeb: "true" } });
    assert.equal(semToken.status, 401);
    assert.deepEqual(semToken.corpo, { mensagem: "Sessão inválida." });

    const comToken = await enviarMultipart(url, "gestao", { bytes: grande, campos: { ...corpoBase, exibirNaWeb: "true" } });
    assert.equal(comToken.status, 400);
    assert.deepEqual(comToken.corpo, { mensagem: "A imagem aceita no máximo 5 MB." });

    const campoErrado = await enviarMultipart(url, "gestao", {
      bytes: Buffer.from([0xff, 0xd8, 0xff, 0x00]),
      nomeCampo: "arquivo",
      campos: { ...corpoBase, exibirNaWeb: "true" },
    });
    assert.equal(campoErrado.status, 400);
    assert.deepEqual(campoErrado.corpo, { mensagem: "Não foi possível ler o formulário." });

    assert.equal(arquivos.guardadas.length, 0);
    assert.equal(await contarCampanhas(), antes);
  } finally {
    await app.close();
    await limparCampanhas(criados.splice(0));
    await pool.query(
      "delete from usuario where conta_id like 'teste-campanha-%' and conta_id <> 'teste-campanha-gestao'",
    );
    rmSync(saidaDoServidorDeTeste(), { recursive: true, force: true });
  }
});

test("POST multipart válido responde 201 e guarda a imagem", async () => {
  const arquivos = arquivoFalso();
  const { app, url } = await subirNest(arquivos);
  try {
    const resposta = await enviarMultipart(url, "gestao", {
      bytes: Buffer.from([0xff, 0xd8, 0xff, 0x00]),
      campos: { ...corpoBase, titulo: "Campanha HTTP válida", exibirNaWeb: "true" },
    });
    assert.equal(resposta.status, 201);
    const corpo = resposta.corpo as {
      id: string;
      titulo: string;
      exibirNaWeb: boolean;
      temImagem: boolean;
    };
    criados.push(corpo.id);
    assert.equal(corpo.titulo, "Campanha HTTP válida");
    assert.equal(corpo.exibirNaWeb, true);
    assert.equal(corpo.temImagem, true);
    assert.equal(arquivos.guardadas.length, 1);
    assert.equal(arquivos.guardadas[0].chave.startsWith(`campanha/${corpo.id}/`), true);
    assert.equal(arquivos.guardadas[0].chave.endsWith(".jpg"), true);
    const linha = await pool.query(
      "select imagem_chave, exibir_na_web from campanha where id = $1",
      [corpo.id],
    );
    assert.equal(linha.rowCount, 1);
    assert.equal(linha.rows[0].imagem_chave, arquivos.guardadas[0].chave);
    assert.equal(linha.rows[0].exibir_na_web, true);
  } finally {
    await app.close();
    await limparCampanhas(criados.splice(0));
    await pool.query(
      "delete from usuario where conta_id like 'teste-campanha-%' and conta_id <> 'teste-campanha-gestao'",
    );
    rmSync(saidaDoServidorDeTeste(), { recursive: true, force: true });
  }
});

const BYTES_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x11, 0x22]);
const BYTES_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x33]);
const BYTES_WEBP = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x08, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50,
]);

test("imagem: lê os bytes guardados com o tipo da extensão (JPEG, PNG e WebP)", async () => {
  const arquivos = arquivoFalso();
  try {
    const casos = [
      { bytes: BYTES_JPEG, mimetype: "image/jpeg", tipo: "image/jpeg" },
      { bytes: BYTES_PNG, mimetype: "image/png", tipo: "image/png" },
      { bytes: BYTES_WEBP, mimetype: "image/webp", tipo: "image/webp" },
    ];
    for (const caso of casos) {
      const campanha = await criarOk(
        arquivos,
        { titulo: `Folder ${caso.tipo}` },
        { imagem: caso.bytes, mimetype: caso.mimetype },
      );
      const lida = await lerImagemCampanha(
        { autorizacao: "Bearer gestao", id: campanha.id },
        deps(arquivos),
      );
      assert.equal(lida.tipo, caso.tipo);
      assert.deepEqual(lida.bytes, caso.bytes);
    }
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("imagem: sem token 401, outro papel 403, id que não é UUID, inexistente e sem imagem 404", async () => {
  const arquivos = arquivoFalso();
  try {
    const semImagem = await criarOk(arquivos, { titulo: "Sem folder para ler" });
    const comImagem = await criarOk(
      arquivos,
      { titulo: "Com folder para ler" },
      { imagem: BYTES_JPEG },
    );

    const semToken = await esperarErro(() =>
      lerImagemCampanha({ id: comImagem.id }, deps(arquivos)),
    );
    assert.equal(semToken.status, 401);
    assert.equal(semToken.mensagem, "Sessão inválida.");

    const tokenInvalido = await esperarErro(() =>
      lerImagemCampanha({ autorizacao: "Bearer nao-existe", id: comImagem.id }, deps(arquivos)),
    );
    assert.equal(tokenInvalido.status, 401);

    const outroPapel = await esperarErro(() =>
      lerImagemCampanha({ autorizacao: "Bearer medicina", id: comImagem.id }, deps(arquivos)),
    );
    assert.equal(outroPapel.status, 403);
    assert.equal(outroPapel.mensagem, "Sem permissão para cadastrar campanha.");

    for (const id of ["nao-e-uuid", "../campanhas", randomUUID()]) {
      const erro = await esperarErro(() =>
        lerImagemCampanha({ autorizacao: "Bearer gestao", id }, deps(arquivos)),
      );
      assert.equal(erro.status, 404, id);
      assert.equal(erro.mensagem, "Campanha não encontrada.", id);
    }

    const semArquivo = await esperarErro(() =>
      lerImagemCampanha({ autorizacao: "Bearer gestao", id: semImagem.id }, deps(arquivos)),
    );
    assert.equal(semArquivo.status, 404);
    assert.equal(semArquivo.mensagem, "A campanha não tem imagem.");
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("imagem: objeto ausente no balde responde 404 com a mensagem própria", async () => {
  const arquivos = arquivoFalso();
  try {
    const campanha = await criarOk(arquivos, { titulo: "Objeto sumiu" }, { imagem: BYTES_PNG, mimetype: "image/png" });
    arquivos.guardados.clear();
    const erro = await esperarErro(() =>
      lerImagemCampanha({ autorizacao: "Bearer gestao", id: campanha.id }, deps(arquivos)),
    );
    assert.equal(erro.status, 404);
    assert.equal(erro.mensagem, "A imagem da campanha não foi encontrada.");
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("imagem: MinIO fora responde 503", async () => {
  const arquivos = arquivoFalso();
  try {
    const campanha = await criarOk(arquivos, { titulo: "MinIO fora na leitura" }, { imagem: BYTES_JPEG });
    arquivos.falharLer = true;
    const erro = await esperarErro(() =>
      lerImagemCampanha({ autorizacao: "Bearer gestao", id: campanha.id }, deps(arquivos)),
    );
    assert.equal(erro.status, 503);
    assert.equal(erro.mensagem, "Não foi possível carregar a imagem.");
  } finally {
    await limparCampanhas(criados.splice(0));
  }
});

test("GET /campanhas/:id/imagem pela HTTP devolve os bytes com os cabeçalhos do contrato", async () => {
  const arquivos = arquivoFalso();
  const { app, url } = await subirNest(arquivos);
  try {
    const campanha = await criarOk(arquivos, { titulo: "Imagem pela HTTP" }, { imagem: BYTES_PNG, mimetype: "image/png" });

    const resposta = await fetch(`${url}/campanhas/${campanha.id}/imagem`, {
      headers: { authorization: "Bearer gestao" },
    });
    assert.equal(resposta.status, 200);
    assert.equal(resposta.headers.get("content-type"), "image/png");
    assert.equal(resposta.headers.get("content-length"), String(BYTES_PNG.length));
    assert.equal(resposta.headers.get("cache-control"), "private, max-age=300");
    assert.equal(resposta.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(Buffer.from(await resposta.arrayBuffer()), BYTES_PNG);

    const semToken = await fetch(`${url}/campanhas/${campanha.id}/imagem`);
    assert.equal(semToken.status, 401);
    assert.deepEqual(await semToken.json(), { mensagem: "Sessão inválida." });

    const outroPapel = await fetch(`${url}/campanhas/${campanha.id}/imagem`, {
      headers: { authorization: "Bearer medicina" },
    });
    assert.equal(outroPapel.status, 403);
    assert.deepEqual(await outroPapel.json(), { mensagem: "Sem permissão para cadastrar campanha." });

    const inexistente = await fetch(`${url}/campanhas/${randomUUID()}/imagem`, {
      headers: { authorization: "Bearer gestao" },
    });
    assert.equal(inexistente.status, 404);
    assert.deepEqual(await inexistente.json(), { mensagem: "Campanha não encontrada." });
  } finally {
    await app.close();
    await limparCampanhas(criados.splice(0));
    await pool.query(
      "delete from usuario where conta_id like 'teste-campanha-%' and conta_id <> 'teste-campanha-gestao'",
    );
    rmSync(saidaDoServidorDeTeste(), { recursive: true, force: true });
  }
});
