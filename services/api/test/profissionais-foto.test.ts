import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { PayloadTooLargeException, BadRequestException } from "@nestjs/common";
import { ErroHttp } from "../src/auth/erro.ts";
import type { IdentidadeToken, PortasAutenticacao } from "../src/auth/portas.ts";
import { criarPool } from "../src/db/pool.ts";
import { migrar } from "../src/db/migrate.ts";
import type { PortasArquivo } from "../src/profissionais/arquivos.ts";
import { carregarCorpoProfissionalCriacao, criarProfissional } from "../src/profissionais/criar.ts";
import { abrirBancoDescartavel } from "./banco-descartavel.ts";
import { guardarFotoProfissional, lerFotoProfissional, mensagemDeFoto, removerFotoProfissional } from "../src/profissionais/foto.ts";
import { listarProfissionais, obterProfissional } from "../src/profissionais/profissionais.service.ts";

const PREFIXO = "teste-foto";
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);

const ficha = {
  nome: "Foto Teste",
  email: "foto.teste@exemplo.com",
  cbo: "225130",
  numeroConselho: "88001",
  ufConselho: "RS",
  unidade: "UBS Centro",
  equipe: "Equipe 1",
  microarea: "01",
  cpf: "16899535009",
  cns: "100000000000007",
  nascimento: "1990-01-15",
  sexo: "feminino",
  cor: "branca",
  etnia: "",
  naturalidade: "Porto Alegre",
  nacionalidade: "Brasil",
  escolaridade: "superior_completo",
  telefone: "51999999999",
  cep: "90000000",
  logradouro: "Rua A",
  numero: "10",
  complemento: "",
  bairro: "Centro",
  municipio: "Porto Alegre",
  uf: "RS",
  cnes: "1234567",
  cnpj: "",
  tipoVinculo: "clt",
  cargaHoraria: 40,
};

const SEMENTE = "95c1e000-0000-4000-8000-000000000095";
let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;

function urlDoTeste(): string {
  return banco.url;
}

before(async () => {
  banco = await abrirBancoDescartavel("todasaude_fot96_");
  const pool = criarPool(banco.url);
  try {
    await migrar(pool);
  } finally {
    await pool.end();
  }
});

after(async () => {
  if (banco) await banco.apagar();
});

function portas(): PortasAutenticacao {
  const tokens = new Map<string, IdentidadeToken>([
    ["gestao", { sub: `${PREFIXO}-gestor`, email: `${PREFIXO}@todasaude.local`, name: "Gestor", papeis: ["gestao"] }],
    ["medicina", { sub: `${PREFIXO}-medica`, email: `${PREFIXO}-m@todasaude.local`, name: "Médica", papeis: ["medicina"] }],
  ]);
  let n = 0;
  return {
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
      n += 1;
      return { id: `${PREFIXO}-${n}` };
    },
    async apagarUsuario() {},
    async atualizarLogin() {},
    async definirSenhaTemporaria() {},
    async lerAcoesRequeridas() {
      return [];
    },
  };
}

function bucket(opcoes: { falharGuardar?: boolean } = {}) {
  const objetos = new Map<string, { bytes: Buffer; tipo: string }>();
  const apagados: string[] = [];
  const porta: PortasArquivo = {
    async guardar({ chave, bytes, tipo }) {
      if (opcoes.falharGuardar) throw new Error("bucket fechado");
      objetos.set(chave, { bytes, tipo });
    },
    async apagar({ chave }) {
      apagados.push(chave);
      objetos.delete(chave);
    },
    async obter({ chave }) {
      return objetos.get(chave) ?? null;
    },
  };
  return { porta, objetos, apagados };
}

async function limpar(pool: ReturnType<typeof criarPool>) {
  await pool.query(
    `delete from auditoria
     where ficha_id in (
       select p.id from profissional p join usuario u on u.id = p.usuario_id where u.conta_id like $1
     ) or autor_id in (select id from usuario where conta_id like $1)`,
    [`${PREFIXO}%`],
  );
  await pool.query(
    "delete from profissional where usuario_id in (select id from usuario where conta_id like $1)",
    [`${PREFIXO}%`],
  );
  await pool.query("delete from usuario where conta_id like $1", [`${PREFIXO}%`]);
}

async function preparar() {
  const pool = criarPool(urlDoTeste());
  await migrar(pool);
  await limpar(pool);
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, 'Gestor', 'administrador', 'ativo', 'admin', null)`,
    [randomUUID(), `${PREFIXO}-gestor`, `${PREFIXO}@todasaude.local`],
  );
  const esquema = await carregarCorpoProfissionalCriacao(
    fileURLToPath(new URL("../src/profissionais/", import.meta.url)),
  );
  const deps = { pool, portas: portas() };
  const criado = (await criarProfissional(
    { autorizacao: "Bearer gestao", corpo: { ...ficha, clienteId: SEMENTE } },
    deps,
    esquema,
  )) as {
    id: string;
  };
  return { pool, deps, id: criado.id };
}

async function recusa(promessa: Promise<unknown>, status: number, mensagem: string) {
  await assert.rejects(promessa, (erro: unknown) => {
    assert.ok(erro instanceof ErroHttp);
    assert.equal(erro.status, status);
    assert.equal(erro.message, mensagem);
    return true;
  });
}

test("a terceira migração não duplica a coluna da foto", async () => {
  const pool = criarPool(urlDoTeste());
  try {
    await migrar(pool);
    await migrar(pool);
    const coluna = await pool.query(
      "select count(*)::int as n from information_schema.columns where table_name = 'profissional' and column_name = 'foto_chave'",
    );
    assert.equal(coluna.rows[0].n, 1);
    const versao = await pool.query(
      "select count(*)::int as n from schema_migracao where nome = '003_profissional_foto.sql'",
    );
    assert.equal(versao.rows[0].n, 1);
  } finally {
    await pool.end();
  }
});

test("grava a foto, troca apagando a antiga e a lista não a devolve", async () => {
  const { pool, deps, id } = await preparar();
  const { porta, objetos, apagados } = bucket();
  try {
    const sem = await obterProfissional("Bearer gestao", id, deps);
    assert.equal(sem.temFoto, false);
    await recusa(lerFotoProfissional({ autorizacao: "Bearer gestao", id }, deps, porta), 404, "Foto não encontrada.");

    const primeira = await guardarFotoProfissional(
      { autorizacao: "Bearer gestao", id, arquivo: { buffer: PNG } },
      deps,
      porta,
    );
    assert.equal(primeira.temFoto, true);
    assert.equal(JSON.stringify(primeira).includes("foto_chave"), false);
    assert.equal(objetos.size, 1);
    const [chavePng] = [...objetos.keys()];
    assert.match(chavePng!, new RegExp(`^profissional/${id}/[0-9a-f-]{36}\\.png$`));

    const lida = await lerFotoProfissional({ autorizacao: "Bearer gestao", id }, deps, porta);
    assert.equal(lida.tipo, "image/png");
    assert.deepEqual(lida.bytes, PNG);

    await guardarFotoProfissional({ autorizacao: "Bearer gestao", id, arquivo: { buffer: JPEG } }, deps, porta);
    assert.equal(objetos.size, 1);
    assert.deepEqual(apagados, [chavePng]);
    assert.equal((await lerFotoProfissional({ autorizacao: "Bearer gestao", id }, deps, porta)).tipo, "image/jpeg");

    const auditoria = await pool.query(
      "select valor_anterior, valor_novo from auditoria where ficha_id = $1 and campo = 'foto_chave' order by quando",
      [id],
    );
    assert.equal(auditoria.rowCount, 2);
    assert.equal(auditoria.rows[0].valor_anterior, null);
    assert.equal(auditoria.rows[1].valor_anterior, chavePng);

    const lista = await listarProfissionais("Bearer gestao", deps, "Foto Teste");
    assert.equal(lista.length, 1);
    assert.equal(lista[0]!.temFoto, true);
    assert.equal(Object.keys(lista[0]!).includes("foto_chave"), false);
    assert.equal(JSON.stringify(lista).includes("profissional/"), false);
  } finally {
    await limpar(pool);
    await pool.end();
  }
});

test("recusa foto inválida sem tocar no bucket", async () => {
  const { pool, deps, id } = await preparar();
  const { porta, objetos } = bucket();
  try {
    const enviar = (buffer: Buffer) =>
      guardarFotoProfissional({ autorizacao: "Bearer gestao", id, arquivo: { buffer } }, deps, porta);
    await recusa(enviar(Buffer.alloc(0)), 400, "Foto inválida.");
    await recusa(enviar(Buffer.concat([PNG, Buffer.alloc(2_000_000)])), 400, "Foto inválida.");
    await recusa(enviar(Buffer.from("<svg onload=alert(1)>")), 400, "Foto inválida.");
    await recusa(
      guardarFotoProfissional({ autorizacao: "Bearer gestao", id }, deps, porta),
      400,
      "Foto inválida.",
    );
    const limite = Buffer.concat([PNG, Buffer.alloc(2_000_000 - PNG.length)]);
    assert.equal(limite.length, 2_000_000);
    await enviar(limite);
    assert.equal(objetos.size, 1);

    assert.equal(mensagemDeFoto(new PayloadTooLargeException()), "Foto inválida.");
    assert.equal(mensagemDeFoto(new BadRequestException()), "Foto inválida.");
    assert.equal(mensagemDeFoto(new Error("x")), undefined);
  } finally {
    await limpar(pool);
    await pool.end();
  }
});

test("bucket fechado não troca a foto", async () => {
  const { pool, deps, id } = await preparar();
  const aberto = bucket();
  try {
    await guardarFotoProfissional({ autorizacao: "Bearer gestao", id, arquivo: { buffer: PNG } }, deps, aberto.porta);
    const [antiga] = [...aberto.objetos.keys()];
    const fechado = bucket({ falharGuardar: true });
    await recusa(
      guardarFotoProfissional({ autorizacao: "Bearer gestao", id, arquivo: { buffer: JPEG } }, deps, fechado.porta),
      503,
      "Não foi possível guardar a foto.",
    );
    const atual = await pool.query("select foto_chave from profissional where id = $1", [id]);
    assert.equal(atual.rows[0].foto_chave, antiga);
    assert.equal(aberto.apagados.length, 0);
  } finally {
    await limpar(pool);
    await pool.end();
  }
});

test("quem não é gestao e quem não existe não gravam nada", async () => {
  const { pool, deps, id } = await preparar();
  const { porta, objetos, apagados } = bucket();
  try {
    await recusa(
      guardarFotoProfissional({ autorizacao: "Bearer medicina", id, arquivo: { buffer: PNG } }, deps, porta),
      403,
      "Sem permissão para cadastrar profissional.",
    );
    await recusa(
      lerFotoProfissional({ autorizacao: "Bearer medicina", id }, deps, porta),
      403,
      "Sem permissão para cadastrar profissional.",
    );
    await recusa(
      guardarFotoProfissional({ autorizacao: undefined, id, arquivo: { buffer: PNG } }, deps, porta),
      401,
      "Sessão inválida.",
    );
    await recusa(
      guardarFotoProfissional({ autorizacao: "Bearer gestao", id: "nao-e-uuid", arquivo: { buffer: PNG } }, deps, porta),
      404,
      "Profissional não encontrado.",
    );
    assert.equal(objetos.size, 0);

    const fantasma = "00000000-0000-4000-8000-000000000000";
    await recusa(
      guardarFotoProfissional({ autorizacao: "Bearer gestao", id: fantasma, arquivo: { buffer: PNG } }, deps, porta),
      404,
      "Profissional não encontrado.",
    );
    assert.equal(objetos.size, 0);
    assert.equal(apagados.length, 0);
  } finally {
    await limpar(pool);
    await pool.end();
  }
});

test("remove a foto, apaga o objeto, audita e repetir não falha", async () => {
  const { pool, deps, id } = await preparar();
  const { porta, objetos, apagados } = bucket();
  try {
    const remover = () => removerFotoProfissional({ autorizacao: "Bearer gestao", id }, deps, porta);
    assert.equal((await remover()).temFoto, false);
    assert.equal(apagados.length, 0);

    await guardarFotoProfissional({ autorizacao: "Bearer gestao", id, arquivo: { buffer: PNG } }, deps, porta);
    const [chave] = [...objetos.keys()];
    const sem = await remover();
    assert.equal(sem.temFoto, false);
    assert.equal(objetos.size, 0);
    assert.deepEqual(apagados, [chave]);
    await recusa(lerFotoProfissional({ autorizacao: "Bearer gestao", id }, deps, porta), 404, "Foto não encontrada.");

    const lista = await listarProfissionais("Bearer gestao", deps, "Foto Teste");
    assert.equal(lista[0]!.temFoto, false);

    const auditoria = await pool.query(
      "select valor_anterior, valor_novo from auditoria where ficha_id = $1 and campo = 'foto_chave' order by quando desc limit 1",
      [id],
    );
    assert.equal(auditoria.rows[0].valor_anterior, chave);
    assert.equal(auditoria.rows[0].valor_novo, null);

    await remover();
    assert.equal(apagados.length, 1);

    await recusa(
      removerFotoProfissional({ autorizacao: "Bearer medicina", id }, deps, porta),
      403,
      "Sem permissão para cadastrar profissional.",
    );
    await recusa(
      removerFotoProfissional({ autorizacao: "Bearer gestao", id: "00000000-0000-4000-8000-000000000000" }, deps, porta),
      404,
      "Profissional não encontrado.",
    );
  } finally {
    await limpar(pool);
    await pool.end();
  }
});
