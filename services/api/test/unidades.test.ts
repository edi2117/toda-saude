import "reflect-metadata";
import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { test, before, after } from "node:test";
import { fileURLToPath } from "node:url";
import { corpoUnidade, corpoUnidadeCriacao } from "../../../packages/contracts/src/unidade.ts";
import { ErroHttp } from "../src/auth/erro.ts";
import type { IdentidadeToken, PortasAutenticacao } from "../src/auth/portas.ts";
import type { PortasArquivo } from "../src/unidades/unidade.arquivos.ts";
import {
  criarUnidade,
  listarUnidades,
  obterUnidade,
  atualizarUnidade,
} from "../src/unidades/unidade.service.ts";
import { criarPool } from "../src/db/pool.ts";
import { migrar } from "../src/db/migrate.ts";
import { abrirBancoDescartavel } from "./banco-descartavel.ts";

const SEMENTE = "95c1e000-0000-4000-8000-000000000095";

let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;
let pool: ReturnType<typeof criarPool>;
const criados: string[] = [];

const corpoBase = {
  nome: "UBS Centro",
  endereco: "Rua X, 10",
  telefone: "51999999999",
  email: "ubs@saude.local",
  horarioDeFuncionamento: "segunda a sexta das 10 as 22",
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
};

function arquivoFalso(): ArquivoFalso {
  const falso: ArquivoFalso = {
    guardados: new Map(),
    guardadas: [],
    apagadas: [],
    falharGuardar: false,
    falharApagar: false,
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
      async obter(entrada) {
        const guardado = falso.guardados.get(entrada.chave);
        if (!guardado) return null;
        return { bytes: guardado.bytes, tipo: guardado.tipo };
      },
    },
  };
  return falso;
}

function deps(arquivos: ArquivoFalso) {
  return { pool, portas, arquivos: arquivos.arquivos };
}

function corpoCriacao(campos: Record<string, unknown> = {}) {
  return { ...corpoBase, clienteId: SEMENTE, ...campos };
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

async function contarUnidades() {
  const resposta = await pool.query("select count(*)::int as n from unidade");
  return Number(resposta.rows[0].n);
}

async function limparUnidades(ids: string[]) {
  if (ids.length === 0) return;
  await pool.query(
    "delete from auditoria where ficha = 'unidade' and ficha_id = any($1::uuid[])",
    [ids],
  );
  await pool.query("delete from unidade where id = any($1::uuid[])", [ids]);
}

async function criarOk(arquivos: ArquivoFalso, campos: Record<string, unknown> = {}, opcoes: { imagem?: Buffer } = {}) {
  const unidade = await criarUnidade(
    { autorizacao: "Bearer gestao", corpo: corpoCriacao(campos), imagem: opcoes.imagem ? { buffer: opcoes.imagem } : undefined },
    deps(arquivos),
    corpoUnidadeCriacao,
  );
  criados.push(unidade.id);
  return unidade;
}

before(async () => {
  banco = await abrirBancoDescartavel("todasaude_uni96_");
  pool = criarPool(banco.url);
  await migrar(pool);
  const tabelas = await pool.query(
    `select to_regclass('public.schema_migracao') as migracao,
            to_regclass('public.usuario') as usuario`,
  );
  if (!tabelas.rows[0]?.migracao || !tabelas.rows[0]?.usuario) {
    throw new Error(
      "Pré-requisito ausente: schema_migracao/usuario. Aplique o card #24 (001_cadastro_acesso.sql) antes de rodar os testes da unidade.",
    );
  }
  tokens.set("gestao", {
    sub: "teste-unidade-gestao",
    email: "gestao.unidade@todasaude.local",
    name: "Gestão Unidade",
    papeis: ["gestao"],
  });
  tokens.set("medicina", {
    sub: "teste-unidade-medicina",
    email: "medico.unidade@todasaude.local",
    name: "Médico Unidade",
    papeis: ["medicina"],
  });
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, 'teste-unidade-gestao', 'gestao.unidade@todasaude.local', 'Gestão Unidade', 'administrador', 'ativo', 'admin', null)`,
    [randomUUID()],
  );
});

after(async () => {
  await limparUnidades(criados.splice(0));
  await pool.query(
    "delete from auditoria where autor_id in (select id from usuario where conta_id like 'teste-unidade-%')",
  );
  await pool.query("delete from usuario where conta_id like 'teste-unidade-%'");
  await pool.end();
  if (banco) await banco.apagar();
});

test("cria com obrigatórios e lista mostra a unidade", async () => {
  const arquivos = arquivoFalso();
  try {
    const unidade = await criarOk(arquivos, { nome: "UBS Nova" });
    assert.equal(unidade.nome, "UBS Nova");
    assert.equal(unidade.responsavel, null);
    assert.equal(unidade.fotoChave, null);
    assert.equal(arquivos.guardadas.length, 0);

    const linha = await pool.query(
      "select nome, endereco, telefone, email, responsavel, foto_chave from unidade where id = $1",
      [unidade.id],
    );
    assert.equal(linha.rows[0].nome, "UBS Nova");
    assert.equal(linha.rows[0].responsavel, null);
    assert.equal(linha.rows[0].foto_chave, null);

    const lista = await listarUnidades("Bearer gestao", deps(arquivos));
    const item = lista.find((u) => u.id === unidade.id);
    assert.ok(item);
    assert.equal(item?.nome, "UBS Nova");
    assert.equal(item?.email, "ubs@saude.local");
  } finally {
    await limparUnidades(criados.splice(0));
  }
});

test("recusa nome vazio", async () => {
  const arquivos = arquivoFalso();
  const antes = await contarUnidades();
  try {
    const erro = await esperarErro(() =>
      criarUnidade(
        { autorizacao: "Bearer gestao", corpo: corpoCriacao({ nome: "" }) },
        deps(arquivos),
        corpoUnidadeCriacao,
      ),
    );
    assert.equal(erro.status, 400);
    assert.equal(await contarUnidades(), antes);
  } finally {
    await limparUnidades(criados.splice(0));
  }
});

test("recusa e-mail inválido", async () => {
  const arquivos = arquivoFalso();
  const antes = await contarUnidades();
  try {
    const erro = await esperarErro(() =>
      criarUnidade(
        { autorizacao: "Bearer gestao", corpo: corpoCriacao({ email: "não-é-email" }) },
        deps(arquivos),
        corpoUnidadeCriacao,
      ),
    );
    assert.equal(erro.status, 400);
    assert.equal(erro.mensagem, "E-mail inválido.");
    assert.equal(await contarUnidades(), antes);
  } finally {
    await limparUnidades(criados.splice(0));
  }
});

test("recusa e-mail duplicado", async () => {
  const arquivos = arquivoFalso();
  try {
    await criarOk(arquivos, { email: "duplicada@saude.local" });
    const erro = await esperarErro(() =>
      criarUnidade(
        {
          autorizacao: "Bearer gestao",
          corpo: corpoCriacao({ email: "duplicada@saude.local" }),
        },
        deps(arquivos),
        corpoUnidadeCriacao,
      ),
    );
    assert.equal(erro.status, 409);
    assert.equal(erro.mensagem, "E-mail já cadastrado.");
  } finally {
    await limparUnidades(criados.splice(0));
  }
});

test("permite nome duplicado", async () => {
  const arquivos = arquivoFalso();
  try {
    await criarOk(arquivos, { nome: "Mesmo Nome" });
    const unidade = await criarOk(arquivos, { nome: "Mesmo Nome", email: "outro@saude.local" });
    assert.equal(unidade.nome, "Mesmo Nome");
    assert.equal(await contarUnidades(), 2);
  } finally {
    await limparUnidades(criados.splice(0));
  }
});

test("edita unidade e grava auditoria por campo", async () => {
  const arquivos = arquivoFalso();
  try {
    const unidade = await criarOk(arquivos, { nome: "UBS Antiga", responsavel: "Antigo" });
    const atualizada = await atualizarUnidade(
      {
        autorizacao: "Bearer gestao",
        id: unidade.id,
        corpo: {
          ...corpoBase,
          nome: "UBS Nova",
          responsavel: "Novo",
          email: unidade.email,
        },
      },
      deps(arquivos),
      corpoUnidade,
    );
    assert.equal(atualizada.nome, "UBS Nova");
    assert.equal(atualizada.responsavel, "Novo");

    const auditoria = await pool.query(
      `select campo, valor_anterior, valor_novo
       from auditoria where ficha = 'unidade' and ficha_id = $1 and acao = 'editar'
       order by campo`,
      [unidade.id],
    );
    const campos = auditoria.rows.map((r) => ({ campo: r.campo, anterior: r.valor_anterior, novo: r.valor_novo }));
    assert.ok(campos.some((c) => c.campo === "nome" && c.anterior === "UBS Antiga" && c.novo === "UBS Nova"));
    assert.ok(campos.some((c) => c.campo === "responsavel" && c.anterior === "Antigo" && c.novo === "Novo"));
  } finally {
    await limparUnidades(criados.splice(0));
  }
});

test("guarda foto e obter devolve os bytes", async () => {
  const arquivos = arquivoFalso();
  try {
    const imagem = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
    const unidade = await criarOk(arquivos, { email: "foto@saude.local" }, { imagem });
    assert.ok(unidade.fotoChave);
    assert.equal(unidade.fotoChave!.startsWith(`unidade/${unidade.id}/`), true);
    assert.equal(arquivos.guardadas.length, 1);
    assert.equal(arquivos.guardadas[0].tipo, "image/jpeg");

    const obtida = await obterUnidade("Bearer gestao", unidade.id, deps(arquivos));
    assert.equal(obtida.fotoChave, unidade.fotoChave);

    const arquivo = await arquivos.arquivos.obter({ chave: unidade.fotoChave! });
    assert.ok(arquivo);
    assert.equal(arquivo.tipo, "image/jpeg");
    assert.deepEqual(arquivo.bytes, imagem);
  } finally {
    await limparUnidades(criados.splice(0));
  }
});

test("403 para papel não-gestão na criação e listagem", async () => {
  const arquivos = arquivoFalso();
  const antes = await contarUnidades();
  try {
    const cadastro = await esperarErro(() =>
      criarUnidade(
        {
          autorizacao: "Bearer medicina",
          corpo: corpoCriacao({ email: "medicina@saude.local" }),
        },
        deps(arquivos),
        corpoUnidadeCriacao,
      ),
    );
    assert.equal(cadastro.status, 403);
    assert.equal(cadastro.mensagem, "Sem permissão para cadastrar unidade.");
    assert.equal(arquivos.guardadas.length, 0);
    assert.equal(await contarUnidades(), antes);

    const lista = await esperarErro(() => listarUnidades("Bearer medicina", deps(arquivos)));
    assert.equal(lista.status, 403);
    assert.equal(lista.mensagem, "Sem permissão para cadastrar unidade.");
  } finally {
    await limparUnidades(criados.splice(0));
  }
});

test("listagem e busca por nome", async () => {
  const arquivos = arquivoFalso();
  try {
    await criarOk(arquivos, { nome: "UBS Alpha", email: "alpha@saude.local" });
    await criarOk(arquivos, { nome: "UBS Beta", email: "beta@saude.local" });
    await criarOk(arquivos, { nome: "Clínica Gama", email: "gama@saude.local" });

    const todas = await listarUnidades("Bearer gestao", deps(arquivos));
    assert.equal(todas.length, 3);

    const busca = await listarUnidades("Bearer gestao", deps(arquivos), "beta");
    assert.equal(busca.length, 1);
    assert.equal(busca[0].nome, "UBS Beta");

    const buscaAcento = await listarUnidades("Bearer gestao", deps(arquivos), "clínica");
    assert.equal(buscaAcento.length, 1);
    assert.equal(buscaAcento[0].nome, "Clínica Gama");
  } finally {
    await limparUnidades(criados.splice(0));
  }
});

test("obter unidade inexistente retorna 404", async () => {
  const arquivos = arquivoFalso();
  try {
    const erro = await esperarErro(() =>
      obterUnidade("Bearer gestao", randomUUID(), deps(arquivos)),
    );
    assert.equal(erro.status, 404);
    assert.equal(erro.mensagem, "Unidade não encontrada.");
  } finally {
    await limparUnidades(criados.splice(0));
  }
});

test("sem token não cadastra e não lista", async () => {
  const arquivos = arquivoFalso();
  const cadastro = await esperarErro(() =>
    criarUnidade(
      { corpo: corpoCriacao({ email: "semtoken@saude.local" }) },
      deps(arquivos),
      corpoUnidadeCriacao,
    ),
  );
  assert.equal(cadastro.status, 401);
  assert.equal(cadastro.mensagem, "Sessão inválida.");

  const lista = await esperarErro(() => listarUnidades(undefined, deps(arquivos)));
  assert.equal(lista.status, 401);
  assert.equal(lista.mensagem, "Sessão inválida.");
});
