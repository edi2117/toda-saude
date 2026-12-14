// @ts-nocheck — o runner exige o sufixo .ts; o tsconfig desta app não liga allowImportingTsExtensions.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cadastro, contato, entrar, home, nav, quemSomos } from "../app/(publico)/textos.ts";

function frases(valor: unknown): string {
  if (typeof valor === "string") return valor;
  if (Array.isArray(valor)) return valor.map(frases).join("\n");
  if (valor && typeof valor === "object") return Object.values(valor).map(frases).join("\n");
  return "";
}

const proibidos = [
  'type="password"',
  "<form",
  "method=",
  "fetch(",
  "sendBeacon",
  "location.href",
  "sessionStorage",
  '"use server"',
];

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
  });
}

test("home fala Gestão de Saúde e os quatro públicos", () => {
  const textoHome = frases(home);
  const textoQuem = frases(quemSomos);
  for (const trecho of [
    "Gestão de Saúde",
    "A saúde do seu grupo, no mesmo dia em que a equipe age.",
    "Gestão de Saúde é para a sua empresa ou o seu município, o seu condomínio ou o seu bairro. Mostra onde agir, qual campanha publicar e quem precisa de cuidado.",
    "Sua empresa",
    "Seu município",
    "Seu condomínio",
    "Seu bairro",
    "Mapa do grupo",
    "Ainda sem conta",
  ]) {
    assert.ok(textoHome.includes(trecho), trecho);
  }
  assert.ok(textoQuem.includes("Organiza a promoção da saúde"));
  assert.equal(textoHome.includes("Painel, mapa e campanha"), false);
  assert.equal(textoQuem.includes("Painel, mapa e campanha"), false);
});

test("nav aponta para os quatro endereços", () => {
  assert.deepEqual(nav, [
    { rotulo: "Home", href: "/" },
    { rotulo: "Quem somos", href: "/quem-somos" },
    { rotulo: "Contato", href: "/contato" },
    { rotulo: "Entrar", href: "/entrar" },
    { rotulo: "Cadastrar", href: "/cadastrar" },
  ]);
});

test("cadastro pede o tipo do grupo e não pede senha", () => {
  assert.deepEqual(cadastro.tipos, ["Empresa", "Município", "Condomínio", "Bairro"]);
  assert.equal(cadastro.temSenha, false);
  assert.deepEqual(cadastro.campos, ["tipo", "nome do grupo", "responsável", "cargo", "e-mail"]);
});

test("entrar não coleta senha", () => {
  assert.equal(entrar.temSenha, false);
  assert.equal(
    entrar.aviso,
    "O acesso da gestão para empresa, município, condomínio ou bairro ainda não está ligado neste site.",
  );
});

test("cadastro e contato não afirmam envio", () => {
  assert.equal(cadastro.aposEnvio, "O pedido não entra neste site. O acesso não abre agora.");
  assert.equal(contato.aposEnvio, "Nada foi enviado. Este site ainda não guarda mensagem.");
});

test("o site público não envia senha nem formulário", () => {
  const raiz = fileURLToPath(new URL("../app/(publico)/", import.meta.url));
  for (const arquivo of arquivos(raiz)) {
    const fonte = readFileSync(arquivo, "utf8");
    for (const trecho of proibidos) {
      assert.equal(fonte.includes(trecho), false, `${arquivo} contém ${trecho}`);
    }
  }
});
