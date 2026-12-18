import assert from "node:assert/strict";
import { test } from "node:test";
import { corpoProfissional } from "../../../packages/contracts/src/index.ts";

const minimo = {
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

function mensagens(corpo: unknown): string[] {
  const resultado = corpoProfissional.safeParse(corpo);
  return resultado.success ? [] : resultado.error.issues.map((item) => item.message);
}

test("aceita só os campos obrigatórios, com os demais em branco", () => {
  const resultado = corpoProfissional.safeParse(minimo);
  assert.equal(resultado.success, true);
  if (!resultado.success) return;
  assert.equal(resultado.data.cns, "");
  assert.equal(resultado.data.cor, "");
  assert.equal(resultado.data.escolaridade, "");
  assert.equal(resultado.data.cep, "");
  assert.equal(resultado.data.uf, "");
  assert.equal(resultado.data.tipoVinculo, "");
  assert.equal(resultado.data.cargaHoraria, null);
});

test("aceita strings vazias e null nos campos opcionais", () => {
  const resultado = corpoProfissional.safeParse({
    ...minimo,
    cns: "",
    cor: "",
    etnia: "",
    escolaridade: "",
    cep: "",
    uf: "",
    cnes: "",
    cnpj: "",
    tipoVinculo: "",
    cargaHoraria: "",
    logradouro: null,
  });
  assert.equal(resultado.success, true);
});

test("campos obrigatórios continuam obrigatórios", () => {
  for (const [campo, mensagem] of [
    ["nome", "Preencha Nome."],
    ["email", "Preencha E-mail."],
    ["cbo", "Preencha CBO."],
    ["cpf", "CPF inválido."],
    ["nascimento", "Preencha Data de nascimento."],
    ["sexo", "Sexo inválido."],
    ["telefone", "Telefone inválido."],
  ] as const) {
    const { [campo]: _omitido, ...resto } = minimo;
    assert.ok(mensagens(resto).includes(mensagem), `${campo} deveria exigir: ${mensagem}`);
  }
});

test("CBO clínico exige número e UF do conselho", () => {
  const resultado = mensagens({ ...minimo, numeroConselho: "", ufConselho: "" });
  assert.ok(resultado.includes("Preencha Número do conselho."));
  assert.ok(resultado.includes("Preencha UF do conselho."));
});

test("CBO não clínico dispensa o conselho", () => {
  assert.deepEqual(mensagens({ ...minimo, cbo: "514225", numeroConselho: "", ufConselho: "" }), []);
});

test("valores preenchidos continuam validados", () => {
  assert.ok(mensagens({ ...minimo, cep: "123" }).includes("CEP inválido."));
  assert.ok(mensagens({ ...minimo, cns: "123" }).includes("CNS inválido."));
  assert.ok(mensagens({ ...minimo, cor: "azul" }).includes("Cor inválida."));
  assert.ok(mensagens({ ...minimo, uf: "XX" }).includes("UF inválida."));
  assert.ok(mensagens({ ...minimo, cargaHoraria: 80 }).includes("Carga horária acima de 66 horas."));
});

test("etnia só vale para cor indígena", () => {
  assert.ok(mensagens({ ...minimo, cor: "parda", etnia: "Guarani" }).includes("Etnia só vale para cor indígena."));
  const indigena = corpoProfissional.safeParse({ ...minimo, cor: "indigena", etnia: "Guarani" });
  assert.equal(indigena.success && indigena.data.etnia, "Guarani");
});

test("autônomo exige CNPJ", () => {
  assert.ok(mensagens({ ...minimo, tipoVinculo: "autonomo" }).includes("Preencha CNPJ."));
  assert.deepEqual(mensagens({ ...minimo, tipoVinculo: "autonomo", cnpj: "11222333000181" }), []);
});
