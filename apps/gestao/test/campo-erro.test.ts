import assert from "node:assert/strict";
import { test } from "node:test";
import { campoDaMensagem } from "../app/cadastros/profissionais/campo-erro.ts";

test("a mensagem nomeia o campo que falhou", () => {
  assert.equal(campoDaMensagem("Preencha CNPJ."), "cnpj");
  assert.equal(campoDaMensagem("CNPJ inválido."), "cnpj");
  assert.equal(campoDaMensagem("Preencha Número do conselho."), "numeroConselho");
  assert.equal(campoDaMensagem("Número de conselho já cadastrado."), "numeroConselho");
  assert.equal(campoDaMensagem("UF do conselho inválida."), "ufConselho");
  assert.equal(campoDaMensagem("Preencha UF do conselho."), "ufConselho");
  assert.equal(campoDaMensagem("UF inválida."), "uf");
  assert.equal(campoDaMensagem("CBO fora do catálogo."), "cbo");
  assert.equal(campoDaMensagem("Etnia só vale para cor indígena."), "etnia");
  assert.equal(campoDaMensagem("Carga horária acima de 66 horas."), "cargaHoraria");
  assert.equal(campoDaMensagem("CPF já cadastrado."), "cpf");
  assert.equal(campoDaMensagem("CEP inválido."), "cep");
  assert.equal(campoDaMensagem("Sessão inválida."), null);
});
