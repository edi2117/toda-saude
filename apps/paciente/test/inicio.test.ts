import assert from "node:assert/strict";
import { test } from "node:test";
import { frasesDoInicio, inicioVazio } from "../lib/inicio.ts";

test("início sem ficha não inventa pessoa nem ciclo", () => {
  const inicio = inicioVazio();

  assert.equal(inicio.rotuloProfissional, "Profissional que atende");
  assert.equal(inicio.profissional, null);
  assert.equal(inicio.nome, null);
  assert.equal(inicio.idade, null);
  assert.equal(inicio.fase, null);
  assert.equal(inicio.programa, null);
  assert.equal(inicio.tipoSanguineo, null);
  assert.equal(inicio.selo, null);
  assert.equal(inicio.explicacao, null);
  assert.deepEqual(inicio.afericoes, []);
  assert.deepEqual(inicio.atividades, []);
  assert.equal(inicio.qualidadeDeVida, null);
  assert.deepEqual(
    inicio.controle.map((item) => item.rotulo),
    ["Pressão", "Alergia", "Doenças crônicas"],
  );
  assert.ok(inicio.controle.every((item) => item.trava === "Médica" && item.valor === null));
  assert.equal(inicio.historicoFamiliar, "");
  assert.equal(Object.hasOwn(inicio, "cns"), false);
  assert.equal(Object.hasOwn(inicio, "unidade"), false);
});

test("início vazio diz o que ainda não existe", () => {
  const frases = frasesDoInicio(inicioVazio());
  for (const frase of [
    "Profissional que atende",
    "Ainda não há profissional",
    "Ainda não há ficha",
    "Abrir cadastro",
    "Tipo sanguíneo",
    "Ainda não há linha de cuidado.",
    "Última aferição",
    "Ainda não há aferição.",
    "Atividades",
    "Ainda não há atividade.",
    "Qualidade de vida",
    "Sem nota",
    "Dados de controle",
    "Médica",
    "Pressão",
    "Alergia",
    "Doenças crônicas",
    "Ainda não há registro.",
    "Histórico familiar",
    "Você pode atualizar",
  ]) {
    assert.ok(frases.includes(frase), frase);
  }
  const texto = frases.join("\n");
  assert.equal(texto.includes("Mariana"), false);
  assert.equal(texto.includes("CNS"), false);
  assert.equal(texto.includes("unidade"), false);
});
