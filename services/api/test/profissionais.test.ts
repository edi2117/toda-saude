import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { corpoProfissional, servicosCompartilhados } from "../../../packages/contracts/src/index.ts";
import { ErroHttp } from "../src/auth/erro.ts";
import type { AtualizacaoLogin, IdentidadeToken, NovoLogin, PortasAutenticacao, UsuarioAdmin } from "../src/auth/portas.ts";
import { lerEu } from "../src/eu.ts";
import { carregarCorpoProfissionalCriacao, criarProfissional } from "../src/profissionais/criar.ts";
import {
  atualizarProfissional,
  emitirSenhaTemporaria,
  listarProfissionais,
  obterProfissional,
} from "../src/profissionais/profissionais.service.ts";
import { derivarCbo } from "../src/profissionais/cbo.ts";
import { tratarCatalogo } from "../src/profissionais/catalogo.ts";
import { criarPool } from "../src/db/pool.ts";
import { migrar } from "../src/db/migrate.ts";
import { abrirBancoDescartavel } from "./banco-descartavel.ts";

const SEMENTE = "95c1e000-0000-4000-8000-000000000095";
let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;

const fichaValida = {
  nome: "Ana Souza",
  email: "ana@exemplo.com",
  cbo: "225130",
  numeroConselho: "12345",
  ufConselho: "RS",
  unidade: "UBS Centro",
  equipe: "Equipe 1",
  microarea: "01",
  cpf: "52998224725",
  cns: "123456789012345",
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

const CHAVES_CIVIS = [
  "cpf", "cns", "nascimento", "sexo", "cor", "etnia", "naturalidade", "nacionalidade",
  "escolaridade", "telefone", "cep", "logradouro", "numero", "complemento", "bairro",
  "municipio", "uf", "cnes", "cnpj", "tipoVinculo", "cargaHoraria",
] as const;

function urlDoTeste(): string {
  return banco.url;
}

before(async () => {
  banco = await abrirBancoDescartavel("todasaude_pro96_");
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

test("semeia 83 CBOs e a segunda migração não duplica", async () => {
  const pool = criarPool(urlDoTeste());
  try {
    await migrar(pool);
    const fichaAntes = await pool.query(
      "select count(*)::int as n from schema_migracao where nome = '002_profissional_ficha.sql'",
    );
    assert.equal(Number(fichaAntes.rows[0].n), 1);
    await migrar(pool);
    const contagem = await pool.query("select count(*)::int as n from cbo");
    assert.equal(Number(contagem.rows[0].n), 83);
    const versoes = await pool.query(
      "select count(*)::int as n from schema_migracao where nome = '001_profissional.sql'",
    );
    assert.equal(Number(versoes.rows[0].n), 1);
    const fichaDepois = await pool.query(
      "select count(*)::int as n from schema_migracao where nome = '002_profissional_ficha.sql'",
    );
    assert.equal(Number(fichaDepois.rows[0].n), 1);
    const criadoEm = await pool.query(
      "select count(*)::int as n from information_schema.columns where table_name = 'usuario' and column_name = 'criado_em'",
    );
    assert.equal(Number(criadoEm.rows[0].n), 1);
    const valores = await pool.query(
      "select count(*)::int as n from information_schema.columns where table_name = 'auditoria' and column_name in ('valor_anterior', 'valor_novo')",
    );
    assert.equal(Number(valores.rows[0].n), 2);
    const sobra = await pool.query(
      "select to_regclass('public.schema_migrations') as nome",
    );
    assert.equal(sobra.rows[0].nome, null);
  } finally {
    await pool.end();
  }
});

test("recusa nome vazio e CBO que não tem seis dígitos", () => {
  const nomeVazio = corpoProfissional.safeParse({ ...fichaValida, nome: "   " });
  assert.equal(nomeVazio.success, false);
  if (!nomeVazio.success) {
    assert.equal(nomeVazio.error.issues[0]?.message, "Preencha Nome.");
  }

  for (const cbo of ["medico", "22513"]) {
    const fora = corpoProfissional.safeParse({ ...fichaValida, cbo });
    assert.equal(fora.success, false);
    if (!fora.success) {
      assert.equal(fora.error.issues[0]?.message, "CBO fora do catálogo.");
    }
  }
});

test("deriva 225130 como medicina e CRM e devolve nulo para código sem regra", () => {
  assert.deepEqual(derivarCbo("225130"), { papel: "medicina", conselho: "CRM" });
  assert.equal(derivarCbo("000000"), null);
});

test("descarta papel enviado pelo cliente e mantém os serviços compartilhados", () => {
  const corpo = corpoProfissional.parse({ ...fichaValida, papel: "apoio" });
  assert.equal("papel" in corpo, false);
  assert.equal(corpo.cbo, "225130");
  assert.ok(servicosCompartilhados.includes("postgres"));
});

test("guarda o catálogo para gestao e recusa os outros papéis", async () => {
  const pool = criarPool(urlDoTeste());
  const tokens = new Map<string, IdentidadeToken>();
  const admins = new Map<string, UsuarioAdmin | "falha">();
  const portas: PortasAutenticacao = {
    async verificarToken(token) {
      return tokens.get(token) ?? null;
    },
    async lerUsuario(sub) {
      const admin = admins.get(sub);
      if (admin === "falha") throw new Error("admin indisponível");
      if (admin) return admin;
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
  };
  await migrar(pool);
  await pool.query("delete from usuario where conta_id like 'teste-guarda-%'");
  const base = await escutarCatalogo({ pool, portas });
  try {
    const semToken = await pedir(base, "/cbos");
    assert.equal(semToken.status, 401);
    assert.deepEqual(semToken.corpo, { mensagem: "Sessão inválida." });

    const assinatura = await pedir(base, "/cbos", "assinatura-invalida");
    assert.equal(assinatura.status, 401);
    assert.deepEqual(assinatura.corpo, { mensagem: "Sessão inválida." });

    for (const papel of ["medicina", "enfermagem", "odontologia", "apoio", "vigilancia"]) {
      tokens.set(papel, {
        sub: `teste-guarda-${papel}`,
        email: `${papel}@todasaude.local`,
        name: papel,
        papeis: [papel],
      });
      const recusa = await pedir(base, "/cbos", papel);
      assert.equal(recusa.status, 403, papel);
      assert.deepEqual(recusa.corpo, { mensagem: "Sem permissão para cadastrar profissional." });
      const gravado = await pool.query("select id from usuario where conta_id = $1", [
        `teste-guarda-${papel}`,
      ]);
      assert.equal(gravado.rowCount, 0, papel);
    }

    tokens.set("gestao_unidade", {
      sub: "teste-guarda-gestao_unidade",
      email: "gestao_unidade@todasaude.local",
      name: "gestao_unidade",
      papeis: ["gestao_unidade"],
    });
    const recusaGestorSemLinha = await pedir(base, "/cbos", "gestao_unidade");
    assert.equal(recusaGestorSemLinha.status, 401);
    assert.deepEqual(recusaGestorSemLinha.corpo, { mensagem: "Sessão inválida." });
    assert.equal(
      (await pool.query("select id from usuario where conta_id = $1", ["teste-guarda-gestao_unidade"])).rowCount,
      0,
    );

    tokens.set("gestao", {
      sub: "teste-guarda-gestao",
      email: "Gestao.Teste@todasaude.local",
      name: "Gestão Teste",
      papeis: ["gestao"],
    });
    const recusaAdminSemLinha = await pedir(base, "/cbos", "gestao");
    assert.equal(recusaAdminSemLinha.status, 401);
    assert.deepEqual(recusaAdminSemLinha.corpo, { mensagem: "Sessão inválida." });
    assert.equal(
      (await pool.query("select id from usuario where conta_id = $1", ["teste-guarda-gestao"])).rowCount,
      0,
    );

    await pool.query(
      `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       values ($1, 'teste-guarda-gestao', 'gestao.teste@todasaude.local', 'Gestão Teste', 'administrador', 'ativo', 'admin', null)`,
      [randomUUID()],
    );

    const lista = await pedir(base, "/cbos", "gestao");
    assert.equal(lista.status, 200);
    const codigos = lista.corpo as { codigo: string; descricao: string; papel?: string }[];
    assert.equal(codigos.length, 83);
    assert.deepEqual(
      codigos.map((linha) => linha.codigo),
      codigos.map((linha) => linha.codigo).slice().sort(),
    );
    assert.equal(codigos.some((linha) => linha.papel !== undefined), false);

    const medico = await pedir(base, "/cbos/225130", "gestao");
    assert.equal(medico.status, 200);
    assert.equal((medico.corpo as { papel: string }).papel, "medicina");
    assert.equal((medico.corpo as { conselho: string }).conselho, "CRM");
    assert.equal((medico.corpo as { descricao: string }).descricao, "MÉDICO DE FAMÍLIA E COMUNIDADE");

    for (const codigo of ["medico", "22513", "000000"]) {
      const fora = await pedir(base, `/cbos/${codigo}`, "gestao");
      assert.equal(fora.status, 400, codigo);
      assert.deepEqual(fora.corpo, { mensagem: "CBO fora do catálogo." });
    }

    tokens.set("sem-claim", { sub: "teste-guarda-sem-claim" });
    admins.set("teste-guarda-sem-claim", {
      email: "Sem.Claim@todasaude.local",
      nome: "Sem Claim",
      papeis: ["gestao"],
    });
    await pool.query(
      `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       values ($1, 'teste-guarda-sem-claim', 'sem.claim@todasaude.local', 'Sem Claim', 'administrador', 'ativo', 'admin', null)`,
      [randomUUID()],
    );
    const peloAdmin = await pedir(base, "/cbos", "sem-claim");
    assert.equal(peloAdmin.status, 200);

    tokens.set("admin-fora", { sub: "teste-guarda-admin-fora" });
    admins.set("teste-guarda-admin-fora", "falha");
    const falha = await pedir(base, "/cbos", "admin-fora");
    assert.equal(falha.status, 502);
    assert.deepEqual(falha.corpo, { mensagem: "Não foi possível confirmar o login." });
  } finally {
    await pool.query("delete from usuario where conta_id like 'teste-guarda-%'");
    await fechar(base.servidor);
    await pool.end();
  }
});

test("cria o profissional com senha temporária e recusa duplicata", async () => {
  const pool = criarPool(urlDoTeste());
  const esquema = await carregarCorpoProfissionalCriacao(
    fileURLToPath(new URL("../src/profissionais/", import.meta.url)),
  );
  const tokens = new Map<string, IdentidadeToken>();
  const logins: NovoLogin[] = [];
  const apagados: string[] = [];
  let falharCriacao = false;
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
    async criarUsuario(login) {
      if (falharCriacao) throw new Error("autenticação fora");
      logins.push(login);
      return { id: `teste-cria-${logins.length}` };
    },
    async apagarUsuario(id) {
      apagados.push(id);
    },
  };
  tokens.set("gestao", {
    sub: "teste-cria-gestor",
    email: "gestor.cria@todasaude.local",
    name: "Gestor",
    papeis: ["gestao"],
  });
  await migrar(pool);
  await limparCriacoes(pool);
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, 'teste-cria-gestor', 'gestor.cria@todasaude.local', 'Gestor', 'administrador', 'ativo', 'admin', null)`,
    [randomUUID()],
  );
  const deps = { pool, portas };
  const base = await escutarCriacao(deps, esquema);
  const ficha = {
    ...fichaValida,
    email: "Ana.Cria@exemplo.com",
    numeroConselho: " 12345",
    cpf: "11144477735",
    cns: "100000000000002",
  };
  try {
    const criado = await enviar(base, "/profissionais", "gestao", { ...ficha, papel: "apoio" });
    assert.equal(criado.status, 201);
    const corpo = criado.corpo as {
      situacao: string;
      senhaTemporaria: string;
      email: string;
      papel: string;
      conselho: string;
      id: string;
      cpf: string;
      cargaHoraria: number;
    };
    assert.equal(corpo.situacao, "convite_pendente");
    assert.equal(corpo.cpf, "11144477735");
    assert.equal(corpo.cargaHoraria, 40);
    assert.equal(corpo.email, "ana.cria@exemplo.com");
    assert.equal(corpo.papel, "medicina");
    assert.equal(corpo.conselho, "CRM");
    assert.equal(corpo.senhaTemporaria.length, 16);
    assert.match(corpo.senhaTemporaria, /^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789]+$/);
    assert.equal(logins[0]?.username, "ana.cria@exemplo.com");
    assert.equal(logins[0]?.senha, corpo.senhaTemporaria);
    assert.equal(logins[0]?.papel, "medicina");

    const gravado = await pool.query(
      `select u.email, u.tipo, u.situacao, p.papel, p.conselho, p.numero_conselho
       from profissional p join usuario u on u.id = p.usuario_id
       where p.id = $1`,
      [corpo.id],
    );
    assert.equal(gravado.rows[0].email, "ana.cria@exemplo.com");
    assert.equal(gravado.rows[0].tipo, "profissional");
    assert.equal(gravado.rows[0].situacao, "convite_pendente");
    assert.equal(gravado.rows[0].papel, "medicina");
    assert.equal(gravado.rows[0].conselho, "CRM");
    assert.equal(gravado.rows[0].numero_conselho, "12345");
    const auditoria = await pool.query(
      `select acao, campo, valor_anterior, valor_novo, autor_id
       from auditoria where ficha = 'profissional' and ficha_id = $1`,
      [corpo.id],
    );
    assert.equal(auditoria.rowCount, 1);
    assert.equal(auditoria.rows[0].acao, "criar");
    assert.equal(auditoria.rows[0].valor_anterior, null);
    assert.equal(auditoria.rows[0].valor_novo, null);
    const ator = await pool.query("select id from usuario where conta_id = 'teste-cria-gestor'");
    assert.equal(auditoria.rows[0].autor_id, ator.rows[0].id);

    const duplicado = await enviar(base, "/profissionais", "gestao", {
      ...ficha,
      email: "ANA.CRIA@exemplo.com",
      numeroConselho: "999",
    });
    assert.equal(duplicado.status, 409);
    assert.deepEqual(duplicado.corpo, { mensagem: "E-mail já cadastrado como profissional." });

    const conselho = await enviar(base, "/profissionais", "gestao", {
      ...ficha,
      email: "outro.cria@exemplo.com",
      numeroConselho: "12345",
    });
    assert.equal(conselho.status, 409);
    assert.deepEqual(conselho.corpo, { mensagem: "Número de conselho já cadastrado." });

    falharCriacao = true;
    const antes = logins.length;
    const falha = await enviar(base, "/profissionais", "gestao", {
      ...ficha,
      email: "falha.cria@exemplo.com",
      numeroConselho: "777",
      cpf: "10000000957",
      cns: "100000000000013",
    });
    assert.equal(falha.status, 502);
    assert.deepEqual(falha.corpo, { mensagem: "Não foi possível criar o login." });
    assert.equal(logins.length, antes);
    const semLinha = await pool.query("select id from usuario where lower(email) = 'falha.cria@exemplo.com'");
    assert.equal(semLinha.rowCount, 0);
    falharCriacao = false;

    deps.pool = {
      query: pool.query.bind(pool),
      connect: async () => {
        const cliente = await pool.connect();
        return {
          query: async (sql: string, params?: unknown[]) => {
            if (sql.includes("insert into profissional")) throw new Error("falha de banco");
            return cliente.query(sql, params);
          },
          release: () => cliente.release(),
        };
      },
    } as unknown as typeof pool;
    const queda = await enviar(base, "/profissionais", "gestao", {
      ...ficha,
      email: "banco.cria@exemplo.com",
      numeroConselho: "888",
      cpf: "10000001090",
      cns: "100000000000014",
    });
    deps.pool = pool;
    assert.equal(queda.status, 502);
    assert.deepEqual(queda.corpo, { mensagem: "Não foi possível criar o login." });
    assert.deepEqual(apagados, ["teste-cria-2"]);
    const semBanco = await pool.query("select id from usuario where lower(email) = 'banco.cria@exemplo.com'");
    assert.equal(semBanco.rowCount, 0);
  } finally {
    await limparCriacoes(pool);
    await fechar(base.servidor);
    await pool.end();
  }
});

test("todo código do CSV deriva um papel", () => {
  const linhas = readFileSync("cadastros/cbo-cabergs-tiss-2021.csv", "utf8")
    .split(/\r?\n/)
    .filter((linha) => linha.trim().length > 0)
    .slice(1);
  assert.equal(linhas.length, 83);
  for (const linha of linhas) {
    const codigo = linha.slice(0, linha.indexOf(",")).trim();
    assert.notEqual(derivarCbo(codigo), null, codigo);
  }
});

async function limparCriacoes(pool: ReturnType<typeof criarPool>) {
  await pool.query(
    `delete from auditoria
     where autor_id in (select id from usuario where conta_id like 'teste-cria-%')
        or ficha_id in (
          select p.id from profissional p
          join usuario u on u.id = p.usuario_id
          where u.conta_id like 'teste-cria-%'
        )`,
  );
  await pool.query(
    `delete from profissional
     where usuario_id in (select id from usuario where conta_id like 'teste-cria-%')`,
  );
  await pool.query("delete from usuario where conta_id like 'teste-cria-%'");
}

function escutarCriacao(
  deps: { pool: ReturnType<typeof criarPool>; portas: PortasAutenticacao },
  esquema: Awaited<ReturnType<typeof carregarCorpoProfissionalCriacao>>,
) {
  const servidor: Server = createServer(async (req, res) => {
    try {
      const pedacos: Buffer[] = [];
      for await (const pedaco of req) pedacos.push(Buffer.from(pedaco));
      const texto = Buffer.concat(pedacos).toString("utf8");
      const corpo = await criarProfissional(
        {
          autorizacao: typeof req.headers.authorization === "string" ? req.headers.authorization : undefined,
          corpo: texto ? JSON.parse(texto) : {},
        },
        deps,
        esquema,
      );
      res.writeHead(201, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(corpo));
    } catch (erro) {
      const status = erro instanceof ErroHttp ? erro.status : 500;
      const mensagem = erro instanceof Error ? erro.message : "erro";
      res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ mensagem }));
    }
  });
  return new Promise<{ url: string; servidor: Server }>((resolve) => {
    servidor.listen(0, "127.0.0.1", () => {
      const endereco = servidor.address();
      if (!endereco || typeof endereco === "string") throw new Error("sem porta");
      resolve({ url: `http://127.0.0.1:${endereco.port}`, servidor });
    });
  });
}

async function enviar(
  base: { url: string },
  caminho: string,
  token: string,
  corpo: unknown,
) {
  const resposta = await fetch(`${base.url}${caminho}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(
      corpo !== null && typeof corpo === "object" ? { ...corpo, clienteId: SEMENTE } : corpo,
    ),
  });
  return { status: resposta.status, corpo: (await resposta.json()) as unknown };
}

test("abre, edita, troca a senha e conclui o primeiro acesso", async () => {
  const pool = criarPool(urlDoTeste());
  const esquema = await carregarCorpoProfissionalCriacao(
    fileURLToPath(new URL("../src/profissionais/", import.meta.url)),
  );
  const tokens = new Map<string, IdentidadeToken>();
  const atualizacoes: AtualizacaoLogin[] = [];
  const senhas: { id: string; senha: string }[] = [];
  const acoes = new Map<string, string[]>();
  let sequencia = 0;
  let falharAtualizacao = false;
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
    async criarUsuario(login) {
      sequencia += 1;
      const id = `teste-ficha-${sequencia}`;
      acoes.set(id, ["UPDATE_PASSWORD"]);
      return { id };
    },
    async apagarUsuario() {},
    async atualizarLogin(pedido) {
      if (falharAtualizacao) throw new Error("autenticação fora");
      atualizacoes.push(pedido);
    },
    async definirSenhaTemporaria(id, senha) {
      senhas.push({ id, senha });
      acoes.set(id, ["UPDATE_PASSWORD"]);
    },
    async lerAcoesRequeridas(id) {
      return acoes.get(id) ?? [];
    },
  };
  tokens.set("gestao", {
    sub: "teste-ficha-gestor",
    email: "gestor.ficha@todasaude.local",
    name: "Gestor",
    papeis: ["gestao"],
  });
  tokens.set("medicina", {
    sub: "teste-ficha-medicina",
    email: "medicina.ficha@todasaude.local",
    name: "Médica",
    papeis: ["medicina"],
  });
  await migrar(pool);
  await limparFichas(pool);
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, 'teste-ficha-gestor', 'gestor.ficha@todasaude.local', 'Gestor', 'administrador', 'ativo', 'admin', null)`,
    [randomUUID()],
  );
  const deps = { pool, portas };
  const base = await escutarFicha(deps, esquema);
  const ana = {
    ...fichaValida,
    email: "Ana.Ficha@ficha.exemplo.com",
    numeroConselho: "55101",
    cpf: "39053344705",
    cns: "100000000000003",
  };
  try {
    const criada = await enviar(base, "/profissionais", "gestao", ana);
    assert.equal(criada.status, 201);
    const corpo = criada.corpo as { id: string; senhaTemporaria: string; email: string };
    const aberta = await pedirJson(base, "GET", `/profissionais/${corpo.id}`, "gestao");
    assert.equal(aberta.status, 200);
    const ficha = aberta.corpo as Record<string, unknown>;
    assert.equal(ficha.email, "ana.ficha@ficha.exemplo.com");
    assert.equal(ficha.papel, "medicina");
    assert.equal(ficha.conselho, "CRM");
    assert.equal(ficha.situacao, "convite_pendente");
    assert.equal(ficha.cpf, "39053344705");
    assert.equal(ficha.nascimento, "1990-01-15");
    assert.equal("senhaTemporaria" in ficha, false);

    const bruno = await enviar(base, "/profissionais", "gestao", {
      ...ana,
      nome: "Bruno Dias",
      email: "bruno.ficha@ficha.exemplo.com",
      numeroConselho: "55102",
      cpf: "10000000019",
      cns: "100000000000004",
    });
    assert.equal(bruno.status, 201);

    const lista = await pedirJson(base, "GET", "/profissionais", "gestao");
    const nossas = (lista.corpo as { nome: string; email: string; senhaTemporaria?: string }[]).filter((item) =>
      item.email.endsWith("@ficha.exemplo.com"),
    );
    assert.deepEqual(
      nossas.map((item) => item.nome),
      ["Ana Souza", "Bruno Dias"],
    );
    assert.equal(nossas.some((item) => "senhaTemporaria" in item), false);

    const editada = await pedirJson(base, "PATCH", `/profissionais/${corpo.id}`, "gestao", {
      ...ana,
      nome: "Ana Lima",
    });
    assert.equal(editada.status, 200);
    assert.equal((editada.corpo as { nome: string; situacao: string }).nome, "Ana Lima");
    assert.equal((editada.corpo as { situacao: string }).situacao, "convite_pendente");
    assert.equal("senhaTemporaria" in (editada.corpo as object), false);
    const auditoriaNome = await pool.query(
      `select campo, valor_anterior, valor_novo, autor_id
       from auditoria where ficha_id = $1 and campo = 'nome'`,
      [corpo.id],
    );
    assert.equal(auditoriaNome.rowCount, 1);
    assert.equal(auditoriaNome.rows[0].valor_anterior, "Ana Souza");
    assert.equal(auditoriaNome.rows[0].valor_novo, "Ana Lima");
    const gestor = await pool.query("select id from usuario where conta_id = 'teste-ficha-gestor'");
    assert.equal(auditoriaNome.rows[0].autor_id, gestor.rows[0].id);
    assert.equal(atualizacoes.at(-1)?.username, "ana.ficha@ficha.exemplo.com");
    assert.equal(atualizacoes.at(-1)?.papelAnterior, "medicina");
    assert.equal(atualizacoes.at(-1)?.papelNovo, "medicina");

    for (const pedido of [
      ["GET", `/profissionais/${corpo.id}`],
      ["PATCH", `/profissionais/${corpo.id}`],
      ["POST", `/profissionais/${corpo.id}/senha-temporaria`],
    ] as const) {
      const negado = await pedirJson(base, pedido[0], pedido[1], "medicina", pedido[0] === "PATCH" ? ana : undefined);
      assert.equal(negado.status, 403, pedido.join(" "));
      assert.deepEqual(negado.corpo, { mensagem: "Sem permissão para cadastrar profissional." });
    }

    const senha = await pedirJson(base, "POST", `/profissionais/${corpo.id}/senha-temporaria`, "gestao");
    assert.equal(senha.status, 200);
    const nova = (senha.corpo as { senhaTemporaria: string }).senhaTemporaria;
    assert.notEqual(nova, corpo.senhaTemporaria);
    const trilhaSenha = await pool.query(
      `select valor_anterior, valor_novo from auditoria
       where ficha_id = $1 and campo = 'senha_temporaria'`,
      [corpo.id],
    );
    assert.equal(trilhaSenha.rowCount, 1);
    assert.equal(trilhaSenha.rows[0].valor_anterior, null);
    assert.equal(trilhaSenha.rows[0].valor_novo, null);

    const login = await pool.query<{ conta_id: string; id: string }>(
      `select u.conta_id, u.id from usuario u
       join profissional p on p.usuario_id = u.id where p.id = $1`,
      [corpo.id],
    );
    tokens.set("ana", {
      sub: login.rows[0].conta_id,
      email: "ana.ficha@ficha.exemplo.com",
      name: "Ana Lima",
      papeis: ["medicina"],
    });
    const pendente = await pedirJson(base, "GET", "/eu", "ana");
    assert.equal(pendente.status, 200);
    assert.deepEqual(pendente.corpo, {
      tipo: "profissional",
      email: "ana.ficha@ficha.exemplo.com",
      situacao: "convite_pendente",
      papel: "medicina",
    });

    acoes.set(login.rows[0].conta_id, []);
    const ativa = await pedirJson(base, "GET", "/eu", "ana");
    assert.equal(ativa.status, 200);
    assert.equal((ativa.corpo as { situacao: string }).situacao, "ativo");
    const trilhaSituacao = await pool.query(
      `select autor_id, valor_anterior, valor_novo from auditoria
       where ficha_id = $1 and campo = 'situacao'`,
      [corpo.id],
    );
    assert.equal(trilhaSituacao.rowCount, 1);
    assert.equal(trilhaSituacao.rows[0].valor_anterior, "convite_pendente");
    assert.equal(trilhaSituacao.rows[0].valor_novo, "ativo");
    assert.equal(trilhaSituacao.rows[0].autor_id, login.rows[0].id);

    const repetida = await pedirJson(base, "POST", `/profissionais/${corpo.id}/senha-temporaria`, "gestao");
    assert.equal(repetida.status, 409);
    assert.deepEqual(repetida.corpo, { mensagem: "A senha já foi definida." });

    const emailRepetido = await pedirJson(base, "PATCH", `/profissionais/${corpo.id}`, "gestao", {
      ...ana,
      nome: "Ana Lima",
      email: "BRUNO.FICHA@ficha.exemplo.com",
    });
    assert.equal(emailRepetido.status, 409);
    assert.deepEqual(emailRepetido.corpo, { mensagem: "E-mail já cadastrado como profissional." });
    const conselhoRepetido = await pedirJson(base, "PATCH", `/profissionais/${corpo.id}`, "gestao", {
      ...ana,
      nome: "Ana Lima",
      numeroConselho: "55102",
    });
    assert.equal(conselhoRepetido.status, 409);
    assert.deepEqual(conselhoRepetido.corpo, { mensagem: "Número de conselho já cadastrado." });

    const promovida = await pedirJson(base, "PATCH", `/profissionais/${(bruno.corpo as { id: string }).id}`, "gestao", {
      ...ana,
      nome: "Bruno Dias",
      email: "bruno.ficha@ficha.exemplo.com",
      cbo: "223505",
      numeroConselho: "55102",
      cpf: "10000000019",
      cns: "100000000000004",
    });
    assert.equal(promovida.status, 200);
    assert.equal((promovida.corpo as { papel: string; conselho: string }).papel, "enfermagem");
    assert.equal((promovida.corpo as { conselho: string }).conselho, "COREN");
    assert.equal(atualizacoes.at(-1)?.papelAnterior, "medicina");
    assert.equal(atualizacoes.at(-1)?.papelNovo, "enfermagem");

    falharAtualizacao = true;
    const antes = await pool.query("select nome from usuario where id = $1", [login.rows[0].id]);
    const queda = await pedirJson(base, "PATCH", `/profissionais/${corpo.id}`, "gestao", {
      ...ana,
      nome: "Ana Que Nao Grava",
    });
    assert.equal(queda.status, 502);
    assert.deepEqual(queda.corpo, { mensagem: "Não foi possível atualizar o login." });
    const depois = await pool.query("select nome from usuario where id = $1", [login.rows[0].id]);
    assert.equal(depois.rows[0].nome, antes.rows[0].nome);

    const ausente = await pedirJson(base, "GET", "/profissionais/00000000-0000-0000-0000-000000000000", "gestao");
    assert.equal(ausente.status, 404);
    assert.deepEqual(ausente.corpo, { mensagem: "Profissional não encontrado." });
  } finally {
    await limparFichas(pool);
    await fechar(base.servidor);
    await pool.end();
  }
});

function escutarFicha(
  deps: { pool: ReturnType<typeof criarPool>; portas: PortasAutenticacao },
  esquema: Awaited<ReturnType<typeof carregarCorpoProfissionalCriacao>>,
) {
  const servidor: Server = createServer(async (req, res) => {
    const caminho = (req.url ?? "/").split("?")[0] ?? "/";
    const busca = new URL(req.url ?? "/", "http://127.0.0.1").searchParams.get("q") ?? undefined;
    const autorizacao = typeof req.headers.authorization === "string" ? req.headers.authorization : undefined;
    try {
      const pedacos: Buffer[] = [];
      for await (const pedaco of req) pedacos.push(Buffer.from(pedaco));
      const texto = Buffer.concat(pedacos).toString("utf8");
      const corpo = texto ? (JSON.parse(texto) as unknown) : {};
      let status = 200;
      let resposta: unknown;
      if (req.method === "POST" && caminho === "/profissionais") {
        status = 201;
        resposta = await criarProfissional({ autorizacao, corpo }, deps, esquema);
      } else if (req.method === "GET" && caminho === "/profissionais") {
        resposta = await listarProfissionais(autorizacao, deps, busca);
      } else if (req.method === "GET" && caminho === "/eu") {
        resposta = await lerEu(autorizacao, deps);
      } else if (req.method === "POST" && /^\/profissionais\/[^/]+\/senha-temporaria$/.test(caminho)) {
        resposta = await emitirSenhaTemporaria({ autorizacao, id: caminho.split("/")[2] ?? "" }, deps);
      } else if (req.method === "GET" && /^\/profissionais\/[^/]+$/.test(caminho)) {
        resposta = await obterProfissional(autorizacao, caminho.split("/")[2] ?? "", deps);
      } else if (req.method === "PATCH" && /^\/profissionais\/[^/]+$/.test(caminho)) {
        resposta = await atualizarProfissional(
          { autorizacao, id: caminho.split("/")[2] ?? "", corpo },
          deps,
          esquema,
        );
      } else {
        status = 404;
        resposta = { mensagem: "Profissional não encontrado." };
      }
      res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(resposta));
    } catch (erro) {
      const status = erro instanceof ErroHttp ? erro.status : 500;
      const mensagem = erro instanceof Error ? erro.message : "erro";
      res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ mensagem }));
    }
  });
  return new Promise<{ url: string; servidor: Server }>((resolve) => {
    servidor.listen(0, "127.0.0.1", () => {
      const endereco = servidor.address();
      if (!endereco || typeof endereco === "string") throw new Error("sem porta");
      resolve({ url: `http://127.0.0.1:${endereco.port}`, servidor });
    });
  });
}

async function pedirJson(
  base: { url: string },
  metodo: string,
  caminho: string,
  token?: string,
  corpo?: unknown,
) {
  const resposta = await fetch(`${base.url}${caminho}`, {
    method: metodo,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(corpo !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
  });
  const texto = await resposta.text();
  return { status: resposta.status, corpo: texto ? (JSON.parse(texto) as unknown) : null };
}

async function limparFichas(pool: ReturnType<typeof criarPool>) {
  await pool.query(
    `delete from auditoria
     where ficha_id in (
       select p.id from profissional p
       join usuario u on u.id = p.usuario_id
       where u.conta_id like 'teste-ficha-%'
     ) or autor_id in (select id from usuario where conta_id like 'teste-ficha-%')`,
  );
  await pool.query(
    `delete from profissional
     where usuario_id in (select id from usuario where conta_id like 'teste-ficha-%')`,
  );
  await pool.query("delete from usuario where conta_id like 'teste-ficha-%'");
}

function escutarCatalogo(deps: { pool: ReturnType<typeof criarPool>; portas: PortasAutenticacao }) {
  const servidor: Server = createServer(async (req, res) => {
    try {
      const corpo = await tratarCatalogo(
        {
          caminho: (req.url ?? "/").split("?")[0] ?? "/",
          autorizacao: typeof req.headers.authorization === "string" ? req.headers.authorization : undefined,
        },
        deps,
      );
      res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(corpo));
    } catch (erro) {
      const status = erro instanceof ErroHttp ? erro.status : 500;
      const mensagem = erro instanceof Error ? erro.message : "erro";
      res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ mensagem }));
    }
  });
  return new Promise<{ url: string; servidor: Server }>((resolve) => {
    servidor.listen(0, "127.0.0.1", () => {
      const endereco = servidor.address();
      if (!endereco || typeof endereco === "string") throw new Error("sem porta");
      resolve({ url: `http://127.0.0.1:${endereco.port}`, servidor });
    });
  });
}

async function pedir(base: { url: string }, caminho: string, token?: string) {
  const resposta = await fetch(`${base.url}${caminho}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  return { status: resposta.status, corpo: (await resposta.json()) as unknown };
}

function fechar(servidor: Server) {
  return new Promise<void>((resolve, reject) => {
    servidor.close((erro) => (erro ? reject(erro) : resolve()));
  });
}

function portasGestao(prefixo: string) {
  const apagados: string[] = [];
  let sequencia = 0;
  const tokens = new Map<string, IdentidadeToken>();
  tokens.set("gestao", {
    sub: `${prefixo}-gestor`,
    email: `${prefixo}@todasaude.local`,
    name: "Gestor",
    papeis: ["gestao"],
  });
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
      sequencia += 1;
      return { id: `${prefixo}-${sequencia}` };
    },
    async apagarUsuario(id) {
      apagados.push(id);
    },
    async atualizarLogin() {},
    async definirSenhaTemporaria() {},
    async lerAcoesRequeridas() {
      return [];
    },
  };
  return { portas, apagados };
}

async function limparPrefixo(pool: ReturnType<typeof criarPool>, prefixo: string) {
  await pool.query(
    `delete from auditoria
     where ficha_id in (
       select p.id from profissional p
       join usuario u on u.id = p.usuario_id
       where u.conta_id like $1
     ) or autor_id in (select id from usuario where conta_id like $1)`,
    [`${prefixo}%`],
  );
  await pool.query(
    `delete from profissional
     where usuario_id in (select id from usuario where conta_id like $1)`,
    [`${prefixo}%`],
  );
  await pool.query("delete from usuario where conta_id like $1", [`${prefixo}%`]);
}

async function prepararAdminPrefixo(pool: ReturnType<typeof criarPool>, prefixo: string) {
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, 'Gestor', 'administrador', 'ativo', 'admin', null)`,
    [randomUUID(), `${prefixo}-gestor`, `${prefixo}@todasaude.local`],
  );
}

test("grava a ficha civil, o endereço e o vínculo", async () => {
  const pool = criarPool(urlDoTeste());
  const esquema = await carregarCorpoProfissionalCriacao(
    fileURLToPath(new URL("../src/profissionais/", import.meta.url)),
  );
  const { portas } = portasGestao("teste-grava");
  await migrar(pool);
  await limparPrefixo(pool, "teste-grava");
  await prepararAdminPrefixo(pool, "teste-grava");
  const base = await escutarFicha({ pool, portas }, esquema);
  const corpo = {
    ...fichaValida,
    email: "grava.ficha@exemplo.com",
    numeroConselho: "77001",
    cpf: "10000000108",
    cns: "100000000000005",
    cnes: "",
    cnpj: "12345678000195",
  };
  try {
    const criada = await enviar(base, "/profissionais", "gestao", corpo);
    assert.equal(criada.status, 201);
    const resposta = criada.corpo as Record<string, unknown>;
    assert.equal(resposta.papel, "medicina");
    assert.equal(resposta.conselho, "CRM");
    assert.equal(resposta.nascimento, "1990-01-15");
    assert.equal(String(resposta.nascimento).includes("T"), false);
    assert.equal(resposta.cnes, null);
    assert.equal(resposta.cnpj, "12345678000195");
    assert.equal("nomeMae" in resposta, false);
    assert.equal("rqe" in resposta, false);
    assert.equal("senhaTemporaria" in resposta, true);

    const aberta = await pedirJson(base, "GET", `/profissionais/${resposta.id}`, "gestao");
    assert.equal(aberta.status, 200);
    const ficha = aberta.corpo as Record<string, unknown>;
    assert.equal("senhaTemporaria" in ficha, false);
    assert.equal(ficha.nascimento, "1990-01-15");
    assert.equal(ficha.cnes, null);

    const editada = await pedirJson(base, "PATCH", `/profissionais/${resposta.id}`, "gestao", {
      ...corpo,
      cargaHoraria: 20,
    });
    assert.equal(editada.status, 200);
    assert.equal((editada.corpo as { cargaHoraria: number }).cargaHoraria, 20);
    const nascimento = await pool.query(
      "select id from auditoria where ficha_id = $1 and campo = 'nascimento'",
      [resposta.id],
    );
    assert.equal(nascimento.rowCount, 0);

    const cpfNovo = await pedirJson(base, "PATCH", `/profissionais/${resposta.id}`, "gestao", {
      ...corpo,
      cargaHoraria: 20,
      cpf: "10000000280",
    });
    assert.equal(cpfNovo.status, 200);
    const trilhaCpf = await pool.query(
      "select valor_anterior, valor_novo from auditoria where ficha_id = $1 and campo = 'cpf'",
      [resposta.id],
    );
    assert.equal(trilhaCpf.rowCount, 0);
  } finally {
    await limparPrefixo(pool, "teste-grava");
    await fechar(base.servidor);
    await pool.end();
  }
});

test("a lista não devolve a ficha civil", async () => {
  const pool = criarPool(urlDoTeste());
  const esquema = await carregarCorpoProfissionalCriacao(
    fileURLToPath(new URL("../src/profissionais/", import.meta.url)),
  );
  const { portas } = portasGestao("teste-lista");
  await migrar(pool);
  await limparPrefixo(pool, "teste-lista");
  await prepararAdminPrefixo(pool, "teste-lista");
  const base = await escutarFicha({ pool, portas }, esquema);
  try {
    const primeira = await enviar(base, "/profissionais", "gestao", {
      ...fichaValida,
      email: "lista.um@exemplo.com",
      numeroConselho: "77011",
      cpf: "10000000361",
      cns: "100000000000006",
    });
    const segunda = await enviar(base, "/profissionais", "gestao", {
      ...fichaValida,
      nome: "Bruno Lista",
      email: "lista.dois@exemplo.com",
      numeroConselho: "77012",
      cpf: "10000000442",
      cns: "100000000000007",
    });
    assert.equal(primeira.status, 201);
    assert.equal(segunda.status, 201);
    const id = (primeira.corpo as { id: string }).id;
    const lista = await pedirJson(base, "GET", "/profissionais", "gestao");
    assert.equal(lista.status, 200);
    const nossas = (lista.corpo as Record<string, unknown>[]).filter((item) =>
      String(item.email).endsWith("@exemplo.com") && String(item.email).startsWith("lista."),
    );
    assert.equal(nossas.length, 2);
    for (const item of nossas) {
      for (const chave of CHAVES_CIVIS) assert.equal(chave in item, false, chave);
    }
    const aberta = await pedirJson(base, "GET", `/profissionais/${id}`, "gestao");
    assert.equal((aberta.corpo as { cpf: string }).cpf, "10000000361");
  } finally {
    await limparPrefixo(pool, "teste-lista");
    await fechar(base.servidor);
    await pool.end();
  }
});

test("filtra profissionais por nome, CPF, unidade e papel", async () => {
  const pool = criarPool(urlDoTeste());
  const esquema = await carregarCorpoProfissionalCriacao(
    fileURLToPath(new URL("../src/profissionais/", import.meta.url)),
  );
  const { portas } = portasGestao("teste-filtro43");
  await migrar(pool);
  await limparPrefixo(pool, "teste-filtro43");
  await prepararAdminPrefixo(pool, "teste-filtro43");
  const deps = { pool, portas };
  const base = await escutarFicha(deps, esquema);
  let sequencia = 0;
  async function criar(alteracoes: Partial<typeof fichaValida>) {
    sequencia += 1;
    const resposta = await enviar(base, "/profissionais", "gestao", {
      ...fichaValida,
      email: `filtro43${sequencia}@exemplo.com`,
      numeroConselho: `880${String(sequencia).padStart(2, "0")}`,
      cns: `1000000000000${String(30 + sequencia)}`,
      ...alteracoes,
    });
    assert.equal(resposta.status, 201, JSON.stringify(resposta.corpo));
    return (resposta.corpo as { id: string }).id;
  }
  async function buscar(q?: string) {
    const caminho = q === undefined ? "/profissionais" : `/profissionais?q=${encodeURIComponent(q)}`;
    const resposta = await pedirJson(base, "GET", caminho, "gestao");
    assert.equal(resposta.status, 200, JSON.stringify(resposta.corpo));
    const itens = resposta.corpo as Record<string, unknown>[];
    for (const item of itens) assert.equal("cpf" in item, false);
    return itens;
  }
  const contem = (itens: Record<string, unknown>[], id: string) => itens.some((item) => item.id === id);
  try {
    const joao = await criar({ nome: "Zzfiltro43 João", cpf: "20000000299" });
    const beta = await criar({ nome: "Zzfiltro43 Beta", unidade: "UBS 1 Norte", cpf: "20000000370" });
    const gama = await criar({ nome: "Zzfiltro43 Gama", cpf: "20000000531" });
    const cpfUnico = await criar({ nome: "Zzfiltro43 Cpf", cpf: "77123456785" });
    const delta = await criar({ nome: "Zzfiltro43 Delta", cpf: "20000000450" });
    const echo = await criar({ nome: "Zzfiltro43 Echo", cbo: "223505", cpf: "20000000612" });
    const porcento = await criar({ nome: "Zzfiltro43 Porcento", cpf: "20000000701" });
    const under = await criar({ nome: "Zzfiltro43 Under_score", cpf: "20000000884" });
    const ana = await criar({ nome: "Zzfiltro43 Ana", cpf: "20000000965" });
    const bruno = await criar({ nome: "Zzfiltro43 Bruno", cpf: "20000001007" });
    const juca = await criar({ nome: "Zzfiltro43 Juca", unidade: "Sala 1", cpf: "20000000108" });
    const kiki = await criar({ nome: "Zzfiltro43 Kiki", unidade: "Sala Norte", cbo: "223505", cpf: "20000001180" });

    for (const q of [undefined, "", "   "]) assert.equal(contem(await buscar(q), joao), true);
    for (const q of ["joao", "JOÃO", "João"]) assert.equal(contem(await buscar(q), joao), true, q);
    assert.equal(contem(await buscar("medico"), joao), false);

    const ubs1 = await buscar("UBS 1");
    assert.equal(contem(ubs1, beta), true);
    assert.equal(contem(ubs1, gama), false);

    assert.equal(contem(await buscar("771.234"), cpfUnico), true);

    const med = await buscar("med");
    assert.equal(contem(med, delta), true);
    assert.equal(contem(med, echo), false);

    assert.equal(contem(await buscar("%"), porcento), false);
    assert.equal(contem(await buscar("_"), porcento), false);
    assert.equal(contem(await buscar("\\"), porcento), false);
    assert.equal(contem(await buscar("under_score"), under), true);
    const zz = await buscar("zzfiltro43");
    assert.equal(contem(zz, porcento), true);
    assert.equal(contem(zz, under), true);
    assert.equal(contem(zz, ana), true);
    assert.equal(contem(zz, bruno), true);
    assert.ok(zz.findIndex((item) => item.id === ana) < zz.findIndex((item) => item.id === bruno));

    const um = await buscar("1");
    assert.equal(contem(um, juca), true);
    assert.equal(contem(um, kiki), false);

    const longa = await pedirJson(base, "GET", `/profissionais?q=${"a".repeat(201)}`, "gestao");
    assert.equal(longa.status, 400);
    assert.deepEqual(longa.corpo, { mensagem: "Busca aceita no máximo 200 caracteres." });

    await assert.rejects(
      () => listarProfissionais("Bearer gestao", deps, []),
      (erro: unknown) => erro instanceof ErroHttp && erro.status === 400 && erro.message === "Busca inválida.",
    );
    await assert.rejects(
      () => listarProfissionais(undefined, deps, []),
      (erro: unknown) => erro instanceof ErroHttp && erro.status === 401 && erro.message === "Sessão inválida.",
    );
  } finally {
    await limparPrefixo(pool, "teste-filtro43");
    await fechar(base.servidor);
    await pool.end();
  }
});

test("recusa cada mensagem da tabela de 400", async () => {
  const pool = criarPool(urlDoTeste());
  const esquema = await carregarCorpoProfissionalCriacao(
    fileURLToPath(new URL("../src/profissionais/", import.meta.url)),
  );
  const { portas } = portasGestao("teste-400");
  await migrar(pool);
  await limparPrefixo(pool, "teste-400");
  await prepararAdminPrefixo(pool, "teste-400");
  const base = await escutarCriacao({ pool, portas }, esquema);
  const casos: { corpo: Record<string, unknown>; mensagem: string }[] = [
    { corpo: { ...fichaValida, cpf: "11111111111" }, mensagem: "CPF inválido." },
    { corpo: { ...fichaValida, cns: "123" }, mensagem: "CNS inválido." },
    { corpo: semChave(fichaValida, "nascimento"), mensagem: "Preencha Data de nascimento." },
    { corpo: { ...fichaValida, nascimento: "1990-02-31" }, mensagem: "Data de nascimento inválida." },
    { corpo: { ...fichaValida, nascimento: "2999-01-01" }, mensagem: "Data de nascimento inválida." },
    { corpo: { ...fichaValida, sexo: "outro" }, mensagem: "Sexo inválido." },
    { corpo: { ...fichaValida, cor: "verde" }, mensagem: "Cor inválida." },
    { corpo: { ...fichaValida, etnia: "Guarani" }, mensagem: "Etnia só vale para cor indígena." },
    { corpo: { ...fichaValida, escolaridade: "nenhuma" }, mensagem: "Escolaridade inválida." },
    { corpo: { ...fichaValida, telefone: "123" }, mensagem: "Telefone inválido." },
    { corpo: { ...fichaValida, cep: "123" }, mensagem: "CEP inválido." },
    { corpo: { ...fichaValida, uf: "XX" }, mensagem: "UF inválida." },
    { corpo: { ...fichaValida, cnes: "12" }, mensagem: "CNES inválido." },
    { corpo: { ...fichaValida, cnpj: "12" }, mensagem: "CNPJ inválido." },
    { corpo: { ...fichaValida, tipoVinculo: "autonomo", cnpj: "" }, mensagem: "Preencha CNPJ." },
    { corpo: { ...fichaValida, numeroConselho: "" }, mensagem: "Preencha Número do conselho." },
    { corpo: { ...fichaValida, ufConselho: "" }, mensagem: "Preencha UF do conselho." },
    { corpo: { ...fichaValida, tipoVinculo: "pj" }, mensagem: "Tipo de vínculo inválido." },
    { corpo: { ...fichaValida, cargaHoraria: 67 }, mensagem: "Carga horária acima de 66 horas." },
  ];
  try {
    for (const caso of casos) {
      const antes = await pool.query("select count(*)::int as n from profissional");
      const resposta = await enviar(base, "/profissionais", "gestao", {
        ...caso.corpo,
        email: `recusa.${casos.indexOf(caso)}@exemplo.com`,
      });
      assert.equal(resposta.status, 400, caso.mensagem);
      assert.deepEqual(resposta.corpo, { mensagem: caso.mensagem });
      const depois = await pool.query("select count(*)::int as n from profissional");
      assert.equal(Number(depois.rows[0].n), Number(antes.rows[0].n), caso.mensagem);
    }
  } finally {
    await limparPrefixo(pool, "teste-400");
    await fechar(base.servidor);
    await pool.end();
  }
});

test("CPF e CNS repetidos respondem 409", async () => {
  const pool = criarPool(urlDoTeste());
  const esquema = await carregarCorpoProfissionalCriacao(
    fileURLToPath(new URL("../src/profissionais/", import.meta.url)),
  );
  const { portas, apagados } = portasGestao("teste-unico");
  await migrar(pool);
  await limparPrefixo(pool, "teste-unico");
  await prepararAdminPrefixo(pool, "teste-unico");
  const deps = { pool, portas };
  const base = await escutarFicha(deps, esquema);
  const um = {
    ...fichaValida,
    email: "unico.um@exemplo.com",
    numeroConselho: "77021",
    cpf: "10000000523",
    cns: "100000000000008",
  };
  const dois = {
    ...fichaValida,
    nome: "Dois Unico",
    email: "unico.dois@exemplo.com",
    numeroConselho: "77022",
    cpf: "10000000604",
    cns: "100000000000009",
  };
  try {
    const primeiro = await enviar(base, "/profissionais", "gestao", um);
    const segundo = await enviar(base, "/profissionais", "gestao", dois);
    assert.equal(primeiro.status, 201);
    assert.equal(segundo.status, 201);
    const cpf = await enviar(base, "/profissionais", "gestao", {
      ...dois,
      email: "unico.cpf@exemplo.com",
      numeroConselho: "77023",
      cns: "100000000000011",
      cpf: um.cpf,
    });
    assert.equal(cpf.status, 409);
    assert.deepEqual(cpf.corpo, { mensagem: "CPF já cadastrado." });
    const cns = await enviar(base, "/profissionais", "gestao", {
      ...dois,
      email: "unico.cns@exemplo.com",
      numeroConselho: "77024",
      cpf: "10000000876",
      cns: um.cns,
    });
    assert.equal(cns.status, 409);
    assert.deepEqual(cns.corpo, { mensagem: "CNS já cadastrado." });

    const idUm = (primeiro.corpo as { id: string }).id;
    const patch = await pedirJson(base, "PATCH", `/profissionais/${idUm}`, "gestao", {
      ...um,
      cpf: dois.cpf,
    });
    assert.equal(patch.status, 409);
    assert.deepEqual(patch.corpo, { mensagem: "CPF já cadastrado." });

    const antes = apagados.length;
    deps.pool = {
      query: pool.query.bind(pool),
      connect: async () => {
        const cliente = await pool.connect();
        return {
          query: async (sql: string, params?: unknown[]) => {
            if (sql.includes("insert into profissional")) {
              const erro = new Error("unique") as Error & { code: string; constraint: string };
              erro.code = "23505";
              erro.constraint = "profissional_cpf_key";
              throw erro;
            }
            return cliente.query(sql, params);
          },
          release: () => cliente.release(),
        };
      },
    } as unknown as typeof pool;
    const forcado = await enviar(base, "/profissionais", "gestao", {
      ...fichaValida,
      email: "unico.forcado@exemplo.com",
      numeroConselho: "77025",
      cpf: "52998224725",
      cns: "100000000000012",
    });
    deps.pool = pool;
    assert.equal(forcado.status, 409);
    assert.deepEqual(forcado.corpo, { mensagem: "CPF já cadastrado." });
    assert.equal(apagados.length, antes + 1);
  } finally {
    await limparPrefixo(pool, "teste-unico");
    await fechar(base.servidor);
    await pool.end();
  }
});

test("ficha sem os campos novos abre com nulo e aceita a ficha nova", async () => {
  const pool = criarPool(urlDoTeste());
  const esquema = await carregarCorpoProfissionalCriacao(
    fileURLToPath(new URL("../src/profissionais/", import.meta.url)),
  );
  const { portas } = portasGestao("teste-legado");
  await migrar(pool);
  await limparPrefixo(pool, "teste-legado");
  await prepararAdminPrefixo(pool, "teste-legado");
  const base = await escutarFicha({ pool, portas }, esquema);
  const usuarioId = randomUUID();
  const profissionalId = randomUUID();
  const nova = {
    ...fichaValida,
    email: "legado.ficha@exemplo.com",
    numeroConselho: "77031",
    cpf: "10000000795",
    cns: "100000000000010",
  };
  try {
    await pool.query(
      `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       values ($1, 'teste-legado-1', 'legado.antigo@exemplo.com', 'Legado', 'profissional', 'ativo', 'profissional', $2)`,
      [usuarioId, SEMENTE],
    );
    await pool.query(
      `insert into profissional (
         id, usuario_id, cbo, papel, conselho, numero_conselho, uf_conselho, unidade, equipe, microarea, cliente_id
       ) values ($1, $2, '225130', 'medicina', 'CRM', '77030', 'RS', 'UBS Centro', 'Equipe 1', '01', $3)`,
      [profissionalId, usuarioId, SEMENTE],
    );
    const aberta = await pedirJson(base, "GET", `/profissionais/${profissionalId}`, "gestao");
    assert.equal(aberta.status, 200);
    const ficha = aberta.corpo as Record<string, unknown>;
    for (const chave of CHAVES_CIVIS) assert.equal(ficha[chave], null, chave);
    const editada = await pedirJson(base, "PATCH", `/profissionais/${profissionalId}`, "gestao", nova);
    assert.equal(editada.status, 200);
    const deNovo = await pedirJson(base, "GET", `/profissionais/${profissionalId}`, "gestao");
    const corpo = deNovo.corpo as Record<string, unknown>;
    assert.equal(corpo.cpf, nova.cpf);
    assert.equal(corpo.cns, nova.cns);
    assert.equal(corpo.nascimento, nova.nascimento);
    assert.equal(corpo.cnes, nova.cnes);
    assert.equal(corpo.cargaHoraria, nova.cargaHoraria);
    assert.equal(corpo.cnpj, null);
  } finally {
    await limparPrefixo(pool, "teste-legado");
    await fechar(base.servidor);
    await pool.end();
  }
});

test("check do conselho aceita CRF e recusa sigla fora da lista", async () => {
  const pool = criarPool(urlDoTeste());
  await migrar(pool);
  const cliente = await pool.connect();
  try {
    await cliente.query("begin");
    const usuarioId = randomUUID();
    const profissionalId = randomUUID();
    await cliente.query(
      `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       values ($1, 'teste-crf-1', 'crf.ficha@exemplo.com', 'CRF', 'profissional', 'ativo', 'profissional', $2)`,
      [usuarioId, SEMENTE],
    );
    await cliente.query(
      `insert into profissional (
         id, usuario_id, cbo, papel, conselho, numero_conselho, uf_conselho, unidade, equipe, microarea, cliente_id
       ) values ($1, $2, '225130', 'medicina', 'CRM', '77040', 'RS', 'UBS Centro', 'Equipe 1', '01', $3)`,
      [profissionalId, usuarioId, SEMENTE],
    );
    await cliente.query("update profissional set conselho = 'CRF' where id = $1", [profissionalId]);
    await assert.rejects(
      () => cliente.query("update profissional set conselho = 'FOO' where id = $1", [profissionalId]),
    );
    await cliente.query("rollback");
  } catch (erro) {
    await cliente.query("rollback");
    throw erro;
  } finally {
    cliente.release();
    await pool.end();
  }
  assert.equal(derivarCbo("223810")?.conselho, "CRFa");
  const linhas = readFileSync("cadastros/cbo-cabergs-tiss-2021.csv", "utf8")
    .split(/\r?\n/)
    .filter((linha) => linha.trim().length > 0)
    .slice(1);
  for (const linha of linhas) {
    const codigo = linha.slice(0, linha.indexOf(",")).trim();
    assert.notEqual(derivarCbo(codigo)?.conselho, "CRF", codigo);
  }
});

test("conselho opcional: aceita dois números em branco e recusa número repetido", async () => {
  const pool = criarPool(urlDoTeste());
  await migrar(pool);
  const cliente = await pool.connect();
  async function inserir(sufixo: string, numero: string) {
    const usuarioId = randomUUID();
    await cliente.query(
      `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       values ($1, $2, $3, 'Conselho', 'profissional', 'ativo', 'profissional', $4)`,
      [usuarioId, `teste-007-${sufixo}`, `conselho007.${sufixo}@exemplo.com`, SEMENTE],
    );
    await cliente.query(
      `insert into profissional (
         id, usuario_id, cbo, papel, conselho, numero_conselho, uf_conselho, unidade, equipe, microarea, cliente_id
       ) values ($1, $2, '225130', 'medicina', 'CRM', $3, 'RS', '', '', '', $4)`,
      [randomUUID(), usuarioId, numero, SEMENTE],
    );
  }
  try {
    await cliente.query("begin");
    await inserir("a", "");
    await inserir("b", "");
    await inserir("c", "99001");
    await cliente.query("savepoint repetido");
    await assert.rejects(() => inserir("d", "99001"));
    await cliente.query("rollback to savepoint repetido");
    await cliente.query("rollback");
  } catch (erro) {
    await cliente.query("rollback");
    throw erro;
  } finally {
    cliente.release();
    await pool.end();
  }
});

function semChave(origem: Record<string, unknown>, chave: string) {
  const copia = { ...origem };
  delete copia[chave];
  return copia;
}
