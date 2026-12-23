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

test("entrar pede login e senha", () => {
  assert.equal(entrar.temSenha, true);
  assert.equal(entrar.login, "Login");
  assert.equal(entrar.senha, "Senha");
  assert.equal(entrar.erro, "Login ou senha não conferem.");
  assert.equal(
    entrar.esqueci,
    "Esqueceu a senha? Peça a redefinição a quem opera o sistema.",
  );
  assert.equal(entrar.destino, "/administracao");
  assert.equal(entrar.href, "/cadastrar");
  const fonte = readFileSync(
    fileURLToPath(new URL("../app/(publico)/entrar/formulario.tsx", import.meta.url)),
    "utf8",
  );
  assert.equal(fonte.includes('type="password"'), true);
  assert.equal(fonte.includes("<form"), true);
  assert.equal(fonte.includes("method="), false);
  assert.equal(fonte.includes("fetch("), false);
  assert.equal(fonte.includes("sessionStorage"), false);
  assert.equal(fonte.includes("entrar.erro"), true);
  assert.equal(fonte.includes("entrar.esqueci"), true);
  assert.equal(fonte.includes("entrar.destino"), true);
  assert.equal(fonte.includes("/entrar/esqueci"), false);
  assert.equal(fonte.includes("urlEsqueciSenha"), false);
});

test("entrar/esqueci mantém redefinirSenha e remove kicker da gestão", () => {
  const fonte = readFileSync(
    fileURLToPath(new URL("../app/(publico)/entrar/esqueci/formulario.tsx", import.meta.url)),
    "utf8",
  );
  assert.equal(fonte.includes("redefinirSenha"), true);
  assert.equal(fonte.includes("Acesso da Gestão"), false);
});

test("entrar/primeira-senha valida confirmação, troca senha e apaga token", () => {
  const fonte = readFileSync(
    fileURLToPath(
      new URL("../app/(publico)/entrar/primeira-senha/formulario.tsx", import.meta.url),
    ),
    "utf8",
  );
  assert.equal(fonte.includes('type="password"'), true);
  assert.equal(fonte.includes("<form"), true);
  assert.equal(fonte.includes("As senhas não conferem."), true);
  assert.equal(fonte.includes("Senha atualizada. Entre de novo com ela."), true);
  assert.equal(fonte.includes("lerToken"), true);
  assert.equal(fonte.includes("esquecerToken"), true);
  assert.equal(fonte.includes("trocarPrimeiraSenha"), true);
});

test("cadastro e contato não afirmam envio", () => {
  assert.equal(cadastro.aposEnvio, "O pedido não entra neste site. O acesso não abre agora.");
  assert.equal(contato.aposEnvio, "Nada foi enviado. Este site ainda não guarda mensagem.");
});

test("o site público não envia senha nem formulário", () => {
  const raiz = fileURLToPath(new URL("../app/(publico)/", import.meta.url));
  const formulariosAuth = [
    join("entrar", "formulario.tsx"),
    join("entrar", "esqueci", "formulario.tsx"),
  ];
  const primeiraSenha = join("entrar", "primeira-senha", "formulario.tsx");
  const proibidosPrimeiraSenha = ["method=", "sendBeacon", "location.href", '"use server"'];
  for (const arquivo of arquivos(raiz)) {
    if (formulariosAuth.some((sufixo) => arquivo.endsWith(sufixo))) continue;
    const fonte = readFileSync(arquivo, "utf8");
    const lista = arquivo.endsWith(primeiraSenha) ? proibidosPrimeiraSenha : proibidos;
    for (const trecho of lista) {
      assert.equal(fonte.includes(trecho), false, `${arquivo} contém ${trecho}`);
    }
  }
});
