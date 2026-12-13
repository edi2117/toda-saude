import assert from "node:assert/strict";
import { test } from "node:test";
import { fraseHome, tituloDocumento, tituloHome } from "../app/textos.ts";

test("a home se chama Administração", () => {
  assert.equal(tituloHome, "Administração");
  assert.equal(fraseHome, "Painel, mapa e campanha. Nenhuma rota recebe identificador de cidadão.");
  assert.equal(tituloDocumento, "Toda Saúde — Administração");
  assert.equal(`${tituloHome}\n${fraseHome}\n${tituloDocumento}`.includes("Gestão"), false);
});
