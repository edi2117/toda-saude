import assert from "node:assert/strict";
import { test } from "node:test";
import { enderecoViaCep } from "../app/cadastros/profissionais/cep.ts";

test("ViaCEP preenche logradouro, bairro, município e UF", () => {
  const endereco = enderecoViaCep({
    cep: "01001-000",
    logradouro: "Praça da Sé",
    complemento: "lado ímpar",
    bairro: "Sé",
    localidade: "São Paulo",
    uf: "SP",
  });
  assert.deepEqual(endereco, {
    logradouro: "Praça da Sé",
    bairro: "Sé",
    municipio: "São Paulo",
    uf: "SP",
  });
});

test("CEP inexistente não preenche o endereço", () => {
  assert.equal(enderecoViaCep({ erro: true }), null);
});
