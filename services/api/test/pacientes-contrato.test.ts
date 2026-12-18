import assert from "node:assert/strict";
import { test } from "node:test";
import { corpoPaciente, corpoSituacaoPaciente, corpoConvenioPaciente } from "../../../packages/contracts/src/index.ts";

const minimo = {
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

test("aceita ficha mínima com criarAcesso false por padrão", () => {
  const r = corpoPaciente.safeParse(minimo);
  assert.equal(r.success, true);
  if (!r.success) return;
  assert.equal(r.data.criarAcesso, false);
  assert.equal(r.data.cns, null);
  assert.equal(r.data.sexo, null);
});

test("criarAcesso true quando enviado", () => {
  const r = corpoPaciente.safeParse({ ...minimo, criarAcesso: true });
  assert.equal(r.success && r.data.criarAcesso, true);
});

test("recusa CPF inválido e e-mail vazio", () => {
  assert.ok(!corpoPaciente.safeParse({ ...minimo, cpf: "11111111111" }).success);
  assert.ok(!corpoPaciente.safeParse({ ...minimo, email: "" }).success);
});

test("situação aceita motivo opcional", () => {
  assert.equal(corpoSituacaoPaciente.safeParse({ situacao: "inativo" }).success, true);
  assert.equal(
    corpoSituacaoPaciente.safeParse({ situacao: "inativo", motivo: "Mudou de cidade" }).success,
    true,
  );
});

test("convênio exige plano e carteira", () => {
  assert.ok(!corpoConvenioPaciente.safeParse({ plano: "", numeroCarteira: "123", ativo: true }).success);
  assert.equal(
    corpoConvenioPaciente.safeParse({
      plano: "Unimed",
      numeroCarteira: "ABC123",
      ativo: true,
    }).success,
    true,
  );
});
