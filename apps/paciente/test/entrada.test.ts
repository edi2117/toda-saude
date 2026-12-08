import assert from "node:assert/strict";
import { test } from "node:test";
import { decidirEntrada } from "../lib/entrada.ts";

test("cidadão autenticado entra no início", () => {
  const decisao = decidirEntrada(200, { papel: "cidadao" });
  assert.deepEqual(decisao, {
    destino: "/",
    mensagem: null,
    encerrarSessao: false,
  });
});

test("papel que não é cidadão não entra no app do paciente", () => {
  const decisao = decidirEntrada(200, { papel: "gestao" });
  assert.equal(decisao.destino, null);
  assert.equal(decisao.mensagem, "Esta entrada não é do app do paciente.");
  assert.equal(decisao.encerrarSessao, true);
});

test("e-mail ou senha que não conferem ficam na entrada", () => {
  const decisao = decidirEntrada(401, {
    erro: "credenciais",
    mensagem: "E-mail ou senha não conferem.",
  });
  assert.equal(decisao.destino, null);
  assert.equal(decisao.mensagem, "E-mail ou senha não conferem.");
  assert.equal(decisao.encerrarSessao, false);
});

test("conta inativa fica na entrada", () => {
  const decisao = decidirEntrada(403, {
    erro: "conta_inativa",
    mensagem: "Esta conta está inativa.",
  });
  assert.equal(decisao.destino, null);
  assert.equal(decisao.mensagem, "Esta conta está inativa.");
  assert.equal(decisao.encerrarSessao, false);
});

test("API fora fica na entrada com o aviso", () => {
  const decisao = decidirEntrada(0, { mensagem: "A API ainda não respondeu." });
  assert.equal(decisao.destino, null);
  assert.equal(decisao.mensagem, "A API ainda não respondeu.");
  assert.equal(decisao.encerrarSessao, false);
});
