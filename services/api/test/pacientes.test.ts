import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import {
  corpoConvenioPaciente,
  corpoPaciente,
  corpoPacienteCriacao,
  corpoSituacaoPaciente,
} from "../../../packages/contracts/src/paciente.ts";
import { ErroHttp } from "../src/auth/erro.ts";
import type { IdentidadeToken, PortasAutenticacao } from "../src/auth/portas.ts";
import { migrar } from "../src/db/migrate.ts";
import { criarPool } from "../src/db/pool.ts";
import { abrirBancoDescartavel } from "./banco-descartavel.ts";
import type { PortasArquivo } from "../src/pacientes/paciente.arquivos.ts";
import {
  guardarFotoPaciente,
  lerFotoPaciente,
  LIMITE_FOTO_PACIENTE,
  removerFotoPaciente,
} from "../src/pacientes/paciente.foto.ts";
import {
  obterProntuarioGestao,
  semearProntuarioGestao,
} from "../src/pacientes/paciente.prontuario.ts";
import {
  alterarSituacaoPaciente,
  atualizarPaciente,
  criarPaciente,
  emitirSenhaTemporariaPaciente,
  type EsquemasPaciente,
  listarPacientes,
  obterPaciente,
  salvarConvenioPaciente,
} from "../src/pacientes/paciente.service.ts";

const SEMENTE = "95c1e000-0000-4000-8000-000000000095";

let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;
let pool: ReturnType<typeof criarPool>;

const pacientesCriados: string[] = [];
const usuariosCriados: string[] = [];

const esquemas: EsquemasPaciente = {
  corpoPaciente,
  corpoPacienteCriacao,
  corpoSituacaoPaciente,
  corpoConvenioPaciente,
};

const PNG_MINIMO = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

const objetos = new Map<string, { bytes: Buffer; tipo: string }>();
const arquivos: PortasArquivo = {
  async guardar(e) {
    objetos.set(e.chave, { bytes: e.bytes, tipo: e.tipo });
  },
  async apagar(e) {
    objetos.delete(e.chave);
  },
  async ler(e) {
    const o = objetos.get(e.chave);
    return o ? { bytes: o.bytes } : null;
  },
  async obter(e) {
    return objetos.get(e.chave) ?? null;
  },
};

function gerarCpfValido(semente: number): string {
  const base = String(100000000 + (semente % 899999999))
    .padStart(9, "0")
    .split("")
    .map(Number);
  let soma = 0;
  for (let i = 0; i < 9; i += 1) soma += base[i]! * (10 - i);
  let d1 = (soma * 10) % 11;
  if (d1 === 10) d1 = 0;
  const com1 = [...base, d1];
  soma = 0;
  for (let i = 0; i < 10; i += 1) soma += com1[i]! * (11 - i);
  let d2 = (soma * 10) % 11;
  if (d2 === 10) d2 = 0;
  return [...com1, d2].join("");
}

const tokens = new Map<string, IdentidadeToken>();
const senhasDefinidas: { id: string; senha: string }[] = [];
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
    throw new Error(`conta ausente: ${sub}`);
  },
  async criarUsuario(login) {
    const id = `conta-${randomUUID()}`;
    return { id };
  },
  async apagarUsuario() {},
  async atualizarLogin() {},
  async definirSenhaTemporaria(id, senha) {
    senhasDefinidas.push({ id, senha });
  },
  async lerAcoesRequeridas() {
    return [];
  },
};

const deps = {
  get pool() {
    return pool;
  },
  portas,
};
const subGestao = `gestao-test-${randomUUID()}`;
const emailGestao = `gestao.${randomUUID()}@teste.local`;

function corpoBase(semente: number, extras: Record<string, unknown> = {}) {
  const cpf = gerarCpfValido(semente);
  return {
    nome: "João Conceição da Silva",
    nascimento: "1988-05-14",
    cpf,
    telefone: "11987654321",
    email: `pac.${randomUUID()}@teste.local`,
    sexo: "masculino",
    tipoSanguineo: "O+",
    cns: String(700000000000000 + (semente % 100000000)).padStart(15, "0").slice(0, 15),
    cep: "01310100",
    logradouro: "Av. Paulista",
    numero: "1000",
    complemento: "Apto 42",
    bairro: "Bela Vista",
    municipio: "São Paulo",
    uf: "SP",
    clienteId: SEMENTE,
    ...extras,
  };
}

before(async () => {
  banco = await abrirBancoDescartavel("todasaude_pac96_");
  pool = criarPool(banco.url);
  await migrar(pool);
  tokens.set("tok-gestao", {
    sub: subGestao,
    email: emailGestao,
    name: "Gestor Teste",
    papeis: ["gestao"],
  });
  tokens.set("tok-medico", {
    sub: `med-${randomUUID()}`,
    email: `med.${randomUUID()}@teste.local`,
    name: "Médico Teste",
    papeis: ["medicina"],
  });
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, 'Gestor Teste', 'administrador', 'ativo', 'admin', null)`,
    [randomUUID(), subGestao, emailGestao],
  );
});

after(async () => {
  if (pacientesCriados.length > 0) {
    await pool.query("delete from auditoria where ficha = 'paciente' and ficha_id = any($1::uuid[])", [
      pacientesCriados,
    ]);
    await pool.query("delete from paciente_sinal_vital where paciente_id = any($1::uuid[])", [pacientesCriados]);
    await pool.query("delete from paciente_registro_clinico where paciente_id = any($1::uuid[])", [
      pacientesCriados,
    ]);
    await pool.query("delete from paciente_medicamento where paciente_id = any($1::uuid[])", [pacientesCriados]);
    await pool.query("delete from paciente_alergia where paciente_id = any($1::uuid[])", [pacientesCriados]);
    await pool.query("delete from paciente_historico_familiar where paciente_id = any($1::uuid[])", [
      pacientesCriados,
    ]);
    await pool.query("delete from paciente_procedimento where paciente_id = any($1::uuid[])", [pacientesCriados]);
    await pool.query("delete from paciente_convenio where paciente_id = any($1::uuid[])", [pacientesCriados]);
    await pool.query("delete from paciente where id = any($1::uuid[])", [pacientesCriados]);
  }
  if (usuariosCriados.length > 0) {
    await pool.query("delete from usuario where id = any($1::uuid[])", [usuariosCriados]);
  }
  await pool.query("delete from usuario where conta_id = $1", [subGestao]);
  await pool.end();
  if (banco) await banco.apagar();
});

test("cria paciente JSON, valida CPF e recusa duplicidade de CPF, e-mail e CNS", async () => {
  const semente = Math.floor(Math.random() * 800000) + 100000;
  const corpo = corpoBase(semente);

  const criado = await criarPaciente(
    { autorizacao: "Bearer tok-gestao", corpo },
    deps,
    esquemas,
  );
  pacientesCriados.push(criado.id);

  assert.equal(criado.nome, "João Conceição da Silva");
  assert.equal(criado.cpf, corpo.cpf);
  assert.equal(criado.situacao, "ativo");
  assert.equal(criado.origem, "equipe");
  assert.equal(criado.usuarioId, null);
  assert.equal(criado.senhaTemporaria, undefined);

  await assert.rejects(
    () =>
      criarPaciente(
        {
          autorizacao: "Bearer tok-gestao",
          corpo: {
            ...corpoBase(semente + 1),
            cpf: "11111111111",
          },
        },
        deps,
        esquemas,
      ),
    (e: unknown) => e instanceof ErroHttp && e.status === 400 && e.message === "CPF inválido.",
  );

  await assert.rejects(
    () =>
      criarPaciente(
        {
          autorizacao: "Bearer tok-gestao",
          corpo: { ...corpoBase(semente + 2), cpf: corpo.cpf },
        },
        deps,
        esquemas,
      ),
    (e: unknown) =>
      e instanceof ErroHttp && e.status === 409 && e.message === "Já existe paciente com este CPF.",
  );

  await assert.rejects(
    () =>
      criarPaciente(
        {
          autorizacao: "Bearer tok-gestao",
          corpo: { ...corpoBase(semente + 3), email: corpo.email as string },
        },
        deps,
        esquemas,
      ),
    (e: unknown) =>
      e instanceof ErroHttp && e.status === 409 && e.message === "Já existe paciente com este e-mail.",
  );

  await assert.rejects(
    () =>
      criarPaciente(
        {
          autorizacao: "Bearer tok-gestao",
          corpo: { ...corpoBase(semente + 4), cns: corpo.cns as string },
        },
        deps,
        esquemas,
      ),
    (e: unknown) =>
      e instanceof ErroHttp && e.status === 409 && e.message === "Já existe paciente com este CNS.",
  );
});

test("create com criarAcesso devolve senhaTemporaria e vincula usuario", async () => {
  const semente = Math.floor(Math.random() * 800000) + 200000;
  const corpo = { ...corpoBase(semente), criarAcesso: true };

  const criado = await criarPaciente(
    { autorizacao: "Bearer tok-gestao", corpo },
    deps,
    esquemas,
  );
  pacientesCriados.push(criado.id);
  if (criado.usuarioId) usuariosCriados.push(criado.usuarioId);

  assert.ok(criado.usuarioId);
  assert.equal(typeof criado.senhaTemporaria, "string");
  assert.ok((criado.senhaTemporaria ?? "").length >= 8);
});

test("recusa papel não-gestão com 403 e retorna 404 para paciente inexistente", async () => {
  await assert.rejects(
    () => listarPacientes("Bearer tok-medico", deps),
    (e: unknown) => e instanceof ErroHttp && e.status === 403,
  );

  await assert.rejects(
    () => listarPacientes(undefined, deps),
    (e: unknown) => e instanceof ErroHttp && (e.status === 401 || e.status === 403),
  );

  await assert.rejects(
    () => obterPaciente("Bearer tok-gestao", randomUUID(), deps),
    (e: unknown) => e instanceof ErroHttp && e.status === 404 && e.message === "Paciente não encontrado.",
  );
});

test("lista busca sem acento, filtra situação e rejeita q/situacao inválidos", async () => {
  const semente = Math.floor(Math.random() * 800000) + 300000;
  const criado = await criarPaciente(
    {
      autorizacao: "Bearer tok-gestao",
      corpo: {
        ...corpoBase(semente),
        nome: "Maria São José Oliveira",
      },
    },
    deps,
    esquemas,
  );
  pacientesCriados.push(criado.id);

  const busca = await listarPacientes("Bearer tok-gestao", deps, "sao jose oliveira");
  assert.ok(busca.some((p) => p.id === criado.id));

  const soAtivos = await listarPacientes("Bearer tok-gestao", deps, undefined, "ativo");
  assert.ok(soAtivos.some((p) => p.id === criado.id));

  await assert.rejects(
    () => listarPacientes("Bearer tok-gestao", deps, "x".repeat(201)),
    (e: unknown) =>
      e instanceof ErroHttp && e.status === 400 && e.message === "Busca aceita no máximo 200 caracteres.",
  );

  await assert.rejects(
    () => listarPacientes("Bearer tok-gestao", deps, undefined, "bloqueado"),
    (e: unknown) => e instanceof ErroHttp && e.status === 400 && e.message === "Situação inválida.",
  );
});

test("edita paciente, emite senha temporária (cria ou reemite) e altera situação com motivo padrão", async () => {
  const semente = Math.floor(Math.random() * 800000) + 400000;
  const corpo = corpoBase(semente, { nome: "Ana Paula Costa" });

  const criado = await criarPaciente(
    { autorizacao: "Bearer tok-gestao", corpo },
    deps,
    esquemas,
  );
  pacientesCriados.push(criado.id);
  assert.equal(criado.usuarioId, null);

  const { clienteId: _clienteDaCriacao, ...corpoDaAlteracao } = corpo;
  const editado = await atualizarPaciente(
    {
      autorizacao: "Bearer tok-gestao",
      id: criado.id,
      corpo: {
        ...corpoDaAlteracao,
        nome: "Ana Paula Costa Silva",
        logradouro: "Rua das Orquídeas",
        numero: "120",
      },
    },
    deps,
    esquemas,
  );
  assert.equal(editado.nome, "Ana Paula Costa Silva");
  assert.equal(editado.logradouro, "Rua das Orquídeas");

  const primeiraSenha = await emitirSenhaTemporariaPaciente(
    { autorizacao: "Bearer tok-gestao", id: criado.id },
    deps,
  );
  assert.equal(typeof primeiraSenha.senhaTemporaria, "string");
  const comAcesso = await obterPaciente("Bearer tok-gestao", criado.id, deps);
  assert.ok(comAcesso.usuarioId);
  usuariosCriados.push(comAcesso.usuarioId!);

  senhasDefinidas.length = 0;
  const reemissao = await emitirSenhaTemporariaPaciente(
    { autorizacao: "Bearer tok-gestao", id: criado.id },
    deps,
  );
  assert.equal(typeof reemissao.senhaTemporaria, "string");
  assert.equal(senhasDefinidas.length, 1);
  assert.equal(senhasDefinidas[0]?.senha, reemissao.senhaTemporaria);

  const inativadoSemMotivo = await alterarSituacaoPaciente(
    {
      autorizacao: "Bearer tok-gestao",
      id: criado.id,
      corpo: { situacao: "inativo" },
    },
    deps,
    esquemas,
  );
  assert.equal(inativadoSemMotivo.situacao, "inativo");
  assert.equal(inativadoSemMotivo.motivoInativacao, "Desativado pela gestão");

  const auditoria = await pool.query<{ acao: string }>(
    `select acao from auditoria
     where ficha = 'paciente' and ficha_id = $1 and campo = 'situacao'
     order by quando desc limit 1`,
    [criado.id],
  );
  assert.equal(auditoria.rows[0]?.acao, "inativar");

  const reativado = await alterarSituacaoPaciente(
    {
      autorizacao: "Bearer tok-gestao",
      id: criado.id,
      corpo: { situacao: "ativo" },
    },
    deps,
    esquemas,
  );
  assert.equal(reativado.situacao, "ativo");
  assert.equal(reativado.motivoInativacao, null);

  const inativadoComMotivo = await alterarSituacaoPaciente(
    {
      autorizacao: "Bearer tok-gestao",
      id: criado.id,
      corpo: { situacao: "inativo", motivo: "Mudança de município" },
    },
    deps,
    esquemas,
  );
  assert.equal(inativadoComMotivo.motivoInativacao, "Mudança de município");
});

test("foto exige gestão, aceita PNG e recusa tipo/tamanho inválidos", async () => {
  const semente = Math.floor(Math.random() * 800000) + 500000;
  const criado = await criarPaciente(
    { autorizacao: "Bearer tok-gestao", corpo: corpoBase(semente) },
    deps,
    esquemas,
  );
  pacientesCriados.push(criado.id);

  await assert.rejects(
    () => lerFotoPaciente({ autorizacao: undefined, id: criado.id }, deps, arquivos),
    (e: unknown) => e instanceof ErroHttp && (e.status === 401 || e.status === 403),
  );
  await assert.rejects(
    () => lerFotoPaciente({ autorizacao: "Bearer tok-medico", id: criado.id }, deps, arquivos),
    (e: unknown) => e instanceof ErroHttp && e.status === 403,
  );

  const comFoto = await guardarFotoPaciente(
    { autorizacao: "Bearer tok-gestao", id: criado.id, arquivo: { buffer: PNG_MINIMO } },
    deps,
    arquivos,
  );
  assert.ok(comFoto.fotoChave?.startsWith(`paciente/${criado.id}/`));
  assert.ok(objetos.has(comFoto.fotoChave!));

  const lida = await lerFotoPaciente(
    { autorizacao: "Bearer tok-gestao", id: criado.id },
    deps,
    arquivos,
  );
  assert.equal(lida.tipo, "image/png");
  assert.ok(lida.bytes.equals(PNG_MINIMO));

  await assert.rejects(
    () =>
      guardarFotoPaciente(
        {
          autorizacao: "Bearer tok-gestao",
          id: criado.id,
          arquivo: { buffer: Buffer.from("nao-e-imagem") },
        },
        deps,
        arquivos,
      ),
    (e: unknown) => e instanceof ErroHttp && e.status === 400 && e.message === "Foto inválida.",
  );

  await assert.rejects(
    () =>
      guardarFotoPaciente(
        {
          autorizacao: "Bearer tok-gestao",
          id: criado.id,
          arquivo: { buffer: Buffer.alloc(LIMITE_FOTO_PACIENTE + 1, 0xff) },
        },
        deps,
        arquivos,
      ),
    (e: unknown) => e instanceof ErroHttp && e.status === 400 && e.message === "Foto inválida.",
  );

  const semFoto = await removerFotoPaciente(
    { autorizacao: "Bearer tok-gestao", id: criado.id },
    deps,
    arquivos,
  );
  assert.equal(semFoto.fotoChave, null);
});

test("salva convênio e semeia prontuário demo de forma idempotente", async () => {
  const semente = Math.floor(Math.random() * 800000) + 600000;
  const criado = await criarPaciente(
    { autorizacao: "Bearer tok-gestao", corpo: corpoBase(semente, { nome: "Carlos Demo" }) },
    deps,
    esquemas,
  );
  pacientesCriados.push(criado.id);

  const convenio = await salvarConvenioPaciente(
    {
      autorizacao: "Bearer tok-gestao",
      id: criado.id,
      corpo: {
        plano: "SUS Municipal / Cartão Cidadão",
        numeroCarteira: "SUS-998877",
        titular: null,
        validade: "2029-12-31",
        ativo: true,
      },
    },
    deps,
    esquemas,
  );
  assert.equal(convenio.plano, "SUS Municipal / Cartão Cidadão");
  assert.equal(convenio.numeroCarteira, "SUS-998877");

  const ficha = await obterPaciente("Bearer tok-gestao", criado.id, deps);
  assert.equal(ficha.convenio?.numeroCarteira, "SUS-998877");

  const vazio = await obterProntuarioGestao("Bearer tok-gestao", criado.id, deps);
  assert.equal(vazio.temDadosClinicos, false);

  const demo = await semearProntuarioGestao("Bearer tok-gestao", criado.id, deps);
  assert.equal(demo.temDadosClinicos, true);
  assert.equal(demo.sinaisVitais.length, 6);
  assert.equal(demo.registrosClinicos.length, 16);
  assert.equal(demo.medicamentos.length, 4);
  assert.equal(demo.alergias.length, 2);
  assert.equal(demo.historicoFamiliar.length, 3);
  assert.equal(demo.procedimentos.length, 3);

  const demo2 = await semearProntuarioGestao("Bearer tok-gestao", criado.id, deps);
  assert.equal(demo2.sinaisVitais.length, 6);
  assert.equal(demo2.registrosClinicos.length, 16);
  assert.equal(demo2.medicamentos.length, 4);
});
