import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { corpoPaciente, corpoSituacaoPaciente } from "../../../packages/contracts/src/paciente.ts";
import { ErroHttp } from "../src/auth/erro.ts";
import type { IdentidadeToken, PortasAutenticacao } from "../src/auth/portas.ts";
import { migrar } from "../src/db/migrate.ts";
import { criarPool } from "../src/db/pool.ts";
import {
  alterarSituacaoPaciente,
  atualizarPaciente,
  criarPaciente,
  emitirSenhaTemporariaPaciente,
  type EsquemasPaciente,
  listarPacientes,
  obterPaciente,
} from "../src/pacientes/paciente.service.ts";

const pool = criarPool(
  (
    process.env.DATABASE_URL ??
    "postgresql://todasaude:todasaude@postgres:5432/todasaude"
  ).replace("@postgres:", "@127.0.0.1:"),
);

const pacientesCriados: string[] = [];
const usuariosCriados: string[] = [];

const esquemas: EsquemasPaciente = {
  corpoPaciente,
  corpoSituacaoPaciente,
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
  async lerUsuario() {
    throw new Error("não usado");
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

const deps = { pool, portas };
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
    ...extras,
  };
}

before(async () => {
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
});

after(async () => {
  if (pacientesCriados.length > 0) {
    await pool.query("delete from auditoria where ficha = 'paciente' and ficha_id = any($1::uuid[])", [
      pacientesCriados,
    ]);
    await pool.query("delete from paciente where id = any($1::uuid[])", [pacientesCriados]);
  }
  if (usuariosCriados.length > 0) {
    await pool.query("delete from usuario where id = any($1::uuid[])", [usuariosCriados]);
  }
  await pool.query("delete from usuario where conta_id = $1", [subGestao]);
  await pool.end();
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

  const editado = await atualizarPaciente(
    {
      autorizacao: "Bearer tok-gestao",
      id: criado.id,
      corpo: {
        ...corpo,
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
