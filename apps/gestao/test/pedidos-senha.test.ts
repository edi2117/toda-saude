import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Junta as quebras de linha do JSX, para a frase ser comparada como aparece na tela. */
function ler(arquivo: string) {
  return readFileSync(arquivo, "utf8").replace(/\s+/g, " ").replaceAll("&quot;", '"');
}

const lista = ler("apps/gestao/app/cadastros/profissionais/page.tsx");
const tela = ler("apps/gestao/app/cadastros/profissionais/pedidos-senha/page.tsx");
const ficha = ler("apps/gestao/app/cadastros/profissionais/[id]/page.tsx");
const esqueci = ler("apps/gestao/app/(publico)/entrar/esqueci/formulario.tsx");
const indice = ler("packages/api-client/src/index.ts");

const ENTREGA =
  "Esta senha não aparece de novo. Entregue pessoalmente ao profissional, depois de conferir o documento com foto.";

type Falha = { ok: boolean; status: number; corpo?: unknown; mensagem?: string };
let api: {
  listarPedidosSenha: (base: string, token: string) => Promise<Falha>;
  aprovarPedidoSenha: (base: string, token: string, id: string, conferencia: string) => Promise<Falha>;
  marcarPedidoSuspeito: (base: string, token: string, id: string) => Promise<Falha>;
};

const raizGestao = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const saida = path.join(raizGestao, `.pedidos-senha-test-${process.pid}`);

before(async () => {
  rmSync(saida, { recursive: true, force: true });
  execFileSync(
    process.execPath,
    [
      path.join(raizGestao, "node_modules/typescript/bin/tsc"),
      ...["--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck"],
      ...["--outDir", saida, path.join(raizGestao, "../../packages/api-client/src/index.ts")],
    ],
    { cwd: raizGestao, stdio: "pipe" },
  );
  const modulo = await import(pathToFileURL(path.join(saida, "index.js")).href);
  api = modulo.default ?? modulo;
});

after(() => rmSync(saida, { recursive: true, force: true }));

test("o api-client chama as três rotas de pedido com token, método e corpo", async () => {
  const original = globalThis.fetch;
  const chamadas: { url: string; metodo?: string; corpo?: unknown; autorizacao?: string }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    chamadas.push({
      url,
      metodo: init.method,
      corpo: init.body,
      autorizacao: (init.headers as Record<string, string>).authorization,
    });
    return new Response(JSON.stringify({ aguardando: 0, pedidos: [] }), { status: 200 });
  }) as typeof fetch;
  try {
    const resposta = await api.listarPedidosSenha("http://api", "tok");
    assert.deepEqual(resposta, { ok: true, status: 200, corpo: { aguardando: 0, pedidos: [] } });
    await api.aprovarPedidoSenha("http://api", "tok", "p/1", "documento com foto");
    await api.marcarPedidoSuspeito("http://api", "tok", "p1");
  } finally {
    globalThis.fetch = original;
  }
  assert.deepEqual(chamadas, [
    { url: "http://api/pedidos-senha", metodo: "GET", corpo: undefined, autorizacao: "Bearer tok" },
    {
      url: "http://api/pedidos-senha/p%2F1/aprovar",
      metodo: "POST",
      corpo: '{"conferencia":"documento com foto"}',
      autorizacao: "Bearer tok",
    },
    { url: "http://api/pedidos-senha/p1/suspeito", metodo: "POST", corpo: undefined, autorizacao: "Bearer tok" },
  ]);
});

test("o api-client devolve a mensagem do erro e não exporta pedir", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ mensagem: "O pedido já foi decidido." }), { status: 409 })) as typeof fetch;
  try {
    assert.deepEqual(await api.marcarPedidoSuspeito("http://api", "tok", "p1"), {
      ok: false,
      status: 409,
      mensagem: "O pedido já foi decidido.",
    });
  } finally {
    globalThis.fetch = original;
  }
  assert.equal("pedir" in api, false);
  assert.ok(indice.includes("export type { PedidoSenha }"));
});

test("a lista de profissionais tem o link com o contador, e sem número quando a chamada falha", () => {
  assert.ok(lista.includes("listarPedidosSenha(urlDaApiPublica(), sessao.token)"));
  assert.ok(lista.includes("if (ativo && resposta.ok) setAguardando(resposta.corpo.aguardando)"));
  assert.ok(lista.includes('<Link href="/cadastros/profissionais/pedidos-senha">'));
  assert.ok(lista.includes('aguardando === null ? "Pedidos de senha" : `Pedidos de senha (${aguardando})`'));
});

test("a tela de pedidos tem as colunas, os rótulos e as frases da spec", () => {
  for (const coluna of [
    "Nome",
    "E-mail",
    "Unidade",
    "Cliente",
    "Último pedido",
    "Vezes",
    "Origem (endereço de rede)",
    "Suspeitos antes",
    "Situação",
    "Conferência",
    "Decidido por",
    "Concluído em",
    "Ações",
  ]) {
    assert.ok(tela.includes(`"${coluna}"`), coluna);
  }
  assert.ok(tela.includes('...(ehAdmin ? ["Cliente"] : [])'));
  for (const frase of [
    "Quem ainda não concluiu o convite não aparece aqui. Gere a senha na ficha do profissional.",
    "Nenhum pedido de senha.",
    "Pedidos de redes diferentes. Confirme com o profissional se foi ele.",
    "primeira: {primeiraOrigem}",
    '"Aberto"',
    '"Aprovado"',
    '"Suspeito"',
    '"Concluído"',
    "Pediu de novo",
    "A senha pode ter mudado. Gere de novo.",
    "A lista mostra até 200 pedidos.",
    "Como conferiu a identidade",
    "Ex.: documento com foto, conferido na unidade. Não escreva o número do documento.",
    "Aprovar e gerar senha",
    "Marcar como suspeito",
    "Gerar outra senha",
    ENTREGA,
    "Pedido marcado como suspeito. Fale com a unidade do profissional antes de aprovar um novo pedido dele.",
    '${process.env.NEXT_PUBLIC_ATENDIMENTO_URL ?? "http://localhost:3012"}/entrar',
    'toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })',
  ]) {
    assert.ok(tela.includes(frase), frase);
  }
});

test("a tela de pedidos lista, aprova e marca suspeito, e some com o botão de suspeito na senha incerta", () => {
  assert.ok(tela.includes("listarPedidosSenha(urlDaApiPublica(), token)"));
  assert.ok(tela.includes("aprovarPedidoSenha(urlDaApiPublica(), token, pedido.id,"));
  assert.ok(tela.includes("marcarPedidoSuspeito(urlDaApiPublica(), token, pedido.id)"));
  assert.ok(tela.includes('pedido.situacao === "aberto" && !pedido.senhaIncerta ?'));
  assert.ok(tela.includes("disabled={enviando}"));
  assert.ok(tela.includes('esquecerToken(); setErro("Sessão inválida.");'));
});

test("a senha gerada fica só no estado da página", () => {
  for (const proibido of ["sessionStorage", "localStorage", "console"]) {
    assert.equal(tela.includes(proibido), false, proibido);
    assert.equal(ficha.includes(proibido), false, proibido);
  }
});

test("a ficha gera a senha temporária só em convite pendente", () => {
  const inicio = ficha.indexOf('{situacao === "convite_pendente" ? (');
  const botao = ficha.indexOf('"Gerar senha temporária"');
  const formulario = ficha.indexOf("<FormularioProfissional");
  assert.ok(inicio !== -1 && inicio < botao && botao < formulario);
  assert.equal(ficha.split('"Gerar senha temporária"').length, 2);
  assert.ok(ficha.includes("emitirSenhaTemporaria(urlDaApiPublica(), sessao.token, id)"));
  assert.ok(ficha.includes(ENTREGA));
});

test("a redefinição direta diz que é só de paciente e aponta o caminho do profissional", () => {
  assert.ok(
    esqueci.includes(
      'Esta tela só funciona no ambiente de desenvolvimento e só para login de paciente. O paciente recupera a senha pelo app. Profissional pede a senha nova em "Esqueci a senha", na entrada do atendimento. Admin e gestor pedem a quem opera o sistema.',
    ),
  );
});
