import assert from "node:assert/strict";
import { test } from "node:test";
import {
  corpoCampanha,
  corpoCampanhaCriacao,
  corpoCliente,
  corpoConvenioPaciente,
  corpoPaciente,
  corpoPacienteCriacao,
  corpoProfissional,
  corpoProfissionalCriacao,
  corpoSituacaoPaciente,
  corpoUnidade,
  corpoUnidadeCriacao,
  corpoUsuario,
  corpoUsuarioCriacao,
} from "./index.ts";

const CLIENTE = "95c1e000-0000-4000-8000-000000000095";

const paciente = {
  nome: "Ana Souza",
  nascimento: "1990-01-15",
  cpf: "52998224725",
  telefone: "51999999999",
  email: "ana@exemplo.com",
  logradouro: "Rua A",
  numero: "10",
  bairro: "Centro",
  municipio: "Porto Alegre",
};

const profissional = {
  nome: "Ana Souza",
  email: "ana@exemplo.com",
  cbo: "225130",
  numeroConselho: "12345",
  ufConselho: "RS",
  cpf: "52998224725",
  nascimento: "1990-01-15",
  sexo: "feminino",
  telefone: "51999999999",
};

const unidade = {
  nome: "UBS Centro",
  endereco: "Rua A, 10",
  telefone: "1133334444",
  email: "ubs@exemplo.com",
  horarioDeFuncionamento: "8h às 17h",
};

const campanha = {
  titulo: "Campanha de exemplo",
  subtitulo: "Subtítulo da campanha",
  descricao: "Descrição da campanha de exemplo.",
  inicio: "2026-12-01",
  fim: "2026-12-31",
  exibirNaWeb: "false",
};

const usuario = {
  perfil: "gestor",
  nome: "Gestor Teste",
  nascimento: "1990-01-15",
  cpf: "529.982.247-25",
  sexo: "F",
  telefone: "11999999999",
  email: "gestor@exemplo.com",
};

function preserva(esquema: { safeParse: (valor: unknown) => { success: boolean; data?: { clienteId?: string } } }, corpo: object) {
  const resultado = esquema.safeParse({ ...corpo, clienteId: CLIENTE });
  assert.equal(resultado.success, true);
  assert.equal(resultado.data?.clienteId, CLIENTE);
}

function descarta(esquema: { safeParse: (valor: unknown) => { success: boolean; data?: object } }, corpo: object) {
  const resultado = esquema.safeParse({ ...corpo, clienteId: CLIENTE });
  assert.equal(resultado.success, true);
  assert.equal(resultado.data !== undefined && "clienteId" in resultado.data, false);
}

test("criação preserva clienteId e alteração descarta", () => {
  preserva(corpoPacienteCriacao, paciente);
  preserva(corpoProfissionalCriacao, profissional);
  preserva(corpoUnidadeCriacao, unidade);
  preserva(corpoCampanhaCriacao, campanha);
  preserva(corpoUsuarioCriacao, usuario);

  descarta(corpoPaciente, paciente);
  descarta(corpoProfissional, profissional);
  descarta(corpoUnidade, unidade);
  descarta(corpoCampanha, campanha);
  descarta(corpoUsuario, usuario);
  descarta(corpoSituacaoPaciente, { situacao: "inativo" });
  descarta(corpoConvenioPaciente, {
    plano: "Plano",
    numeroCarteira: "123",
  });
});

test("criação aceita corpo sem clienteId", () => {
  assert.equal(corpoPacienteCriacao.safeParse(paciente).success, true);
  assert.equal(corpoProfissionalCriacao.safeParse(profissional).success, true);
  assert.equal(corpoUnidadeCriacao.safeParse(unidade).success, true);
  assert.equal(corpoCampanhaCriacao.safeParse(campanha).success, true);
  assert.equal(corpoUsuarioCriacao.safeParse(usuario).success, true);
});

test("contrato de cliente exige os campos do cadastro", () => {
  const completo = {
    nome: "Município de São Paulo",
    tipo: "municipio",
    endereco: "Rua A, 10",
    telefone: "1133334444",
    email: "contato@exemplo.com",
  };
  assert.equal(corpoCliente.safeParse(completo).success, true);
  assert.equal(corpoCliente.safeParse({ ...completo, nome: "" }).success, false);
  assert.equal(corpoCliente.safeParse({ ...completo, tipo: "bairro" }).success, false);
  assert.equal(corpoCliente.safeParse({ ...completo, email: "invalido" }).success, false);
});
