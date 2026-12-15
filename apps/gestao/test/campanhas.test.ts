// @ts-nocheck
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const novo = readFileSync("apps/gestao/app/cadastros/campanhas/novo/page.tsx", "utf8");
const lista = readFileSync("apps/gestao/app/cadastros/campanhas/page.tsx", "utf8");
const aviso = readFileSync("apps/gestao/app/aviso.tsx", "utf8");
const layout = readFileSync("apps/gestao/app/layout.tsx", "utf8");
const sessao = readFileSync("apps/gestao/app/cadastros/profissionais/sessao.ts", "utf8");

test("critério 1: sucesso mostra o toast e navega para a lista sem window.location.assign", () => {
  assert.ok(novo.includes('mostrarAviso("Campanha salva com sucesso.")'));
  assert.ok(novo.includes('router.push("/cadastros/campanhas")'));
  assert.equal(novo.includes("window.location.assign"), false);
  assert.ok(aviso.includes("left: 16"));
  assert.ok(aviso.includes("bottom: 16"));
  assert.ok(aviso.includes("5000"));
  assert.ok(layout.includes("<Aviso />"));
  assert.equal(lista.includes("SEM_PERMISSAO"), false);
  assert.equal(novo.includes("SEM_PERMISSAO"), false);
});

test("critério 3: o botão fica inativo antes do await e volta em caso de falha", () => {
  assert.ok(novo.includes("Salvar campanha"));
  assert.ok(novo.includes("disabled={gravando}"));
  const liga = novo.indexOf("setGravando(true)");
  const espera = novo.indexOf("await criarCampanha");
  assert.notEqual(liga, -1);
  assert.notEqual(espera, -1);
  assert.ok(liga < espera);
  assert.ok(novo.includes("setGravando(false)"));
});

test("lista mostra as colunas, o estado vazio e formata a data em DD/MM/AAAA", () => {
  assert.ok(lista.includes("Nenhuma campanha cadastrada."));
  assert.ok(lista.includes("Nova campanha"));
  assert.ok(lista.includes("Folder"));
  assert.ok(lista.includes("Exibir na web"));
  assert.ok(lista.includes('split("-").reverse().join("/")'));
  assert.equal(lista.includes("YYYY-MM-DD"), false);
});

test("formulário traz os campos, a legenda do folder e sem required", () => {
  for (const texto of [
    "Título",
    "Subtítulo",
    "Início",
    "Fim",
    "Descrição",
    "Exibir na web",
    "Imagem do folder",
    "até 5 MB",
    "JPEG, PNG ou WebP, até 5 MB",
    "accept=\"image/jpeg,image/png,image/webp\"",
  ]) {
    assert.ok(novo.includes(texto), texto);
  }
  assert.equal(/\brequired\b/.test(novo), false);
  assert.ok(novo.includes("maxLength={120}"));
  assert.ok(novo.includes("maxLength={160}"));
  assert.ok(novo.includes("maxLength={4000}"));
  assert.ok(novo.includes("mostrarAviso(resposta.mensagem)"));
});

test("critério 4: o login volta pelas rotas da lista e mantém o redirect_uri igual", () => {
  assert.ok(sessao.includes("/^\\/cadastros\\/profissionais(\\/|$)/"));
  assert.ok(sessao.includes("/^\\/cadastros\\/campanhas(\\/|$)/"));
  assert.equal(sessao.includes("const REDIRECT"), false);
  const linhas = sessao
    .split("\n")
    .filter((linha) => linha.includes("redirect_uri"));
  assert.equal(linhas.length, 2);
  for (const linha of linhas) {
    assert.ok(linha.includes("redirectAtual()"), linha);
  }
  assert.ok(sessao.includes("if (codigo && rotaDeEntrada(atual.pathname))"));
});
