// @ts-nocheck
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const raizApp = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const VALIDAR = "POST http://api.teste/v1/auth/validar";
const EU = "GET http://api.teste/eu";
const TROCAR = "PUT http://api.teste/atendimento/senha";
const LOGIN = "POST http://autenticacao.teste/v1/sessoes";
const CONFERIR = "GET http://autenticacao.teste/v1/sessoes/atual";
const REVOGAR = "DELETE http://autenticacao.teste/v1/sessoes/atual";

const PERFIL = "Esta entrada é só para profissionais ativos da equipe.";
const INATIVA = "Esta conta está inativa.";
const SERVICO = "Serviço de login indisponível. Tente novamente.";
const NAO_SALVOU = "Não foi possível salvar agora. Tente de novo em instantes.";

const originais = {
  fetch: globalThis.fetch,
  storage: Object.getOwnPropertyDescriptor(globalThis, "sessionStorage"),
  timeout: AbortSignal.timeout,
  api: process.env.NEXT_PUBLIC_API_URL,
  autenticacao: process.env.NEXT_PUBLIC_AUTENTICACAO_URL,
};

let dir;
let credencial;
let sessao;
let guardado;
let roteiro;
let chamadas;
let prazos;

before(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "atendimento-credencial-"));
  execFileSync(
    process.execPath,
    [
      path.join(raizApp, "node_modules/typescript/bin/tsc"),
      "--module", "commonjs",
      "--target", "es2022",
      "--moduleResolution", "node",
      "--skipLibCheck",
      "--outDir", dir,
      path.join(raizApp, "app/sessao.ts"),
      path.join(raizApp, "app/credencial.ts"),
    ],
    { cwd: raizApp, stdio: "pipe" },
  );
  const c = await import(pathToFileURL(path.join(dir, "credencial.js")).href);
  const s = await import(pathToFileURL(path.join(dir, "sessao.js")).href);
  credencial = c.default ?? c;
  sessao = s.default ?? s;
});

after(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

beforeEach(() => {
  guardado = new Map();
  roteiro = [];
  chamadas = [];
  prazos = new Map();
  process.env.NEXT_PUBLIC_API_URL = "http://api.teste";
  process.env.NEXT_PUBLIC_AUTENTICACAO_URL = "http://autenticacao.teste";
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    writable: true,
    value: {
      getItem: (chave) => guardado.get(chave) ?? null,
      setItem: (chave, valor) => guardado.set(chave, valor),
      removeItem: (chave) => guardado.delete(chave),
    },
  });
  AbortSignal.timeout = (ms) => {
    const sinal = new AbortController().signal;
    prazos.set(sinal, ms);
    return sinal;
  };
  globalThis.fetch = async (url, opcoes = {}) => {
    const cabecalhos = new Headers(opcoes.headers);
    chamadas.push({
      rota: `${opcoes.method ?? "GET"} ${url}`,
      autorizacao: cabecalhos.get("authorization"),
      tipo: cabecalhos.get("content-type"),
      corpo: opcoes.body ? JSON.parse(opcoes.body) : undefined,
      prazo: prazos.get(opcoes.signal),
      tokenGuardado: guardado.get(sessao.CHAVE_TOKEN) ?? null,
    });
    const passo = roteiro[chamadas.length - 1];
    if (!passo) throw new TypeError("chamada fora do roteiro");
    const [, resposta] = passo;
    if (resposta instanceof Error) throw resposta;
    return resposta;
  };
});

// Roda antes da restauração: roteiro cumprido na ordem e prazo em toda chamada valem para todos os casos.
afterEach(() => {
  try {
    assert.deepEqual(chamadas.map((c) => c.rota), roteiro.map(([rota]) => rota));
    for (const { rota, prazo } of chamadas) {
      assert.equal(prazo, rota === TROCAR ? 45_000 : 10_000, `prazo de ${rota}`);
    }
  } finally {
    globalThis.fetch = originais.fetch;
    AbortSignal.timeout = originais.timeout;
    if (originais.storage) Object.defineProperty(globalThis, "sessionStorage", originais.storage);
    else delete globalThis.sessionStorage;
    restaurarEnv("NEXT_PUBLIC_API_URL", originais.api);
    restaurarEnv("NEXT_PUBLIC_AUTENTICACAO_URL", originais.autenticacao);
  }
});

function restaurarEnv(nome, valor) {
  if (valor === undefined) delete process.env[nome];
  else process.env[nome] = valor;
}

function json(status, corpo = {}) {
  return new Response(JSON.stringify(corpo), { status });
}

function corpoInterrompido(status) {
  return new Response(
    new ReadableStream({ start: (controle) => controle.error(new TypeError("terminated")) }),
    { status },
  );
}

const rede = () => new TypeError("fetch failed");
const prazoVencido = () => new DOMException("The operation timed out.", "TimeoutError");

const validarOk = (extra = {}) =>
  json(200, { perfil: "profissional", situacao: "ativo", acoesRequeridas: [], ...extra });
const validarTemporaria = (situacao) => validarOk({ situacao, acoesRequeridas: ["UPDATE_PASSWORD"] });
const euOk = () => json(200, { situacao: "ativo", papel: "medicina" });
const loginOk = (extra = {}) =>
  json(200, { token: "novo", papel: "medicina", nome: "Ana Souza", email: "ana@teste.local", ...extra });

const USUARIO = {
  nome: "Ana Souza",
  email: "ana@teste.local",
  papel: "medicina",
  situacao: "ativo",
  primeiraSenha: false,
};

function comSessao(token = "tok") {
  sessao.guardarSessao(token, { ...USUARIO, primeiraSenha: true });
}

function sessaoMantida(token = "tok") {
  assert.equal(sessao.lerToken(), token);
  assert.deepEqual(sessao.lerUsuario(), { ...USUARIO, primeiraSenha: true });
}

function storageVazio() {
  assert.deepEqual([...guardado], []);
}

// --- revogar e sairDaEstacao ---

for (const [nome, falha] of [
  ["erro de rede", rede],
  ["timeout", prazoVencido],
  ["503", () => json(503)],
]) {
  test(`revogar: ${nome} e depois 200 confirma na segunda chamada`, async () => {
    roteiro = [[REVOGAR, falha()], [REVOGAR, json(200)]];
    assert.equal(await credencial.revogar("tok"), true);
    assert.deepEqual(chamadas.map((c) => c.autorizacao), ["Bearer tok", "Bearer tok"]);
  });

  test(`revogar: ${nome} duas vezes devolve false sem lançar`, async () => {
    roteiro = [[REVOGAR, falha()], [REVOGAR, falha()]];
    assert.equal(await credencial.revogar("tok"), false);
  });
}

for (const status of [200, 401]) {
  test(`revogar: ${status} confirma sem nova tentativa`, async () => {
    roteiro = [[REVOGAR, json(status)]];
    assert.equal(await credencial.revogar("tok"), true);
  });
}

test("sairDaEstacao: revoga com a sessão ainda guardada e só depois apaga", async () => {
  comSessao();
  roteiro = [[REVOGAR, json(200)]];
  assert.equal(await credencial.sairDaEstacao(), true);
  assert.equal(chamadas[0].autorizacao, "Bearer tok");
  assert.equal(chamadas[0].tokenGuardado, "tok");
  storageVazio();
});

test("sairDaEstacao: sem confirmação do servidor apaga do mesmo jeito e devolve false", async () => {
  comSessao();
  roteiro = [[REVOGAR, rede()], [REVOGAR, json(503)]];
  assert.equal(await credencial.sairDaEstacao(), false);
  storageVazio();
});

test("sairDaEstacao: sem token não chama a rede", async () => {
  assert.equal(await credencial.sairDaEstacao(), true);
});

// --- consultarAcesso ---

for (const contexto of ["login", "sessao"]) {
  test(`consultarAcesso (${contexto}): validar 401 e autenticação 401 recusa`, async () => {
    roteiro = [[VALIDAR, json(401)], [CONFERIR, json(401)]];
    assert.deepEqual(await credencial.consultarAcesso("tok", "medicina", contexto), {
      tipo: "recusar",
      motivo: "perfil",
    });
    assert.deepEqual(chamadas.map((c) => c.autorizacao), ["Bearer tok", "Bearer tok"]);
  });

  for (const [nome, falha] of [
    ["503", () => json(503)],
    ["sem rede", rede],
    ["em timeout", prazoVencido],
  ]) {
    test(`consultarAcesso (${contexto}): validar 401 e autenticação ${nome} é indisponível`, async () => {
      comSessao();
      roteiro = [[VALIDAR, json(401)], [CONFERIR, falha()]];
      assert.deepEqual(await credencial.consultarAcesso("tok", "medicina", contexto), {
        tipo: "indisponivel",
      });
      sessaoMantida();
    });
  }

  test(`consultarAcesso (${contexto}): validar 401, autenticação 200 e segundo validar 200 aceita`, async () => {
    roteiro = [[VALIDAR, json(401)], [CONFERIR, json(200)], [VALIDAR, validarOk()], [EU, euOk()]];
    assert.deepEqual(await credencial.consultarAcesso("tok", "medicina", contexto), {
      tipo: "estacao",
      situacao: "ativo",
      papel: "medicina",
    });
  });
}

test("consultarAcesso: segundo validar 401 com a autenticação viva recusa no login", async () => {
  roteiro = [[VALIDAR, json(401)], [CONFERIR, json(200)], [VALIDAR, json(401)]];
  assert.deepEqual(await credencial.consultarAcesso("tok", "medicina", "login"), {
    tipo: "recusar",
    motivo: "perfil",
  });
});

test("consultarAcesso: segundo validar 401 com a autenticação viva é indisponível na sessão", async () => {
  comSessao();
  roteiro = [[VALIDAR, json(401)], [CONFERIR, json(200)], [VALIDAR, json(401)]];
  assert.deepEqual(await credencial.consultarAcesso("tok", "medicina", "sessao"), {
    tipo: "indisponivel",
  });
  sessaoMantida();
});

test("consultarAcesso: segundo validar sem rede é indisponível", async () => {
  roteiro = [[VALIDAR, json(401)], [CONFERIR, json(200)], [VALIDAR, rede()]];
  assert.deepEqual(await credencial.consultarAcesso("tok", "medicina", "login"), {
    tipo: "indisponivel",
  });
});

for (const [nome, falha] of [
  ["erro de rede", rede],
  ["timeout", prazoVencido],
  ["502", () => json(502)],
  ["corpo interrompido", () => corpoInterrompido(200)],
]) {
  test(`consultarAcesso: validar com ${nome} é indisponível, sem apagar nada`, async () => {
    comSessao();
    roteiro = [[VALIDAR, falha()]];
    assert.deepEqual(await credencial.consultarAcesso("tok", "medicina", "sessao"), {
      tipo: "indisponivel",
    });
    sessaoMantida();
  });
}

test("consultarAcesso: validar 200 sem UPDATE_PASSWORD chama /eu com o mesmo token", async () => {
  roteiro = [[VALIDAR, validarOk()], [EU, euOk()]];
  assert.deepEqual(await credencial.consultarAcesso("tok", "medicina", "sessao"), {
    tipo: "estacao",
    situacao: "ativo",
    papel: "medicina",
  });
  assert.deepEqual(chamadas.map((c) => c.autorizacao), ["Bearer tok", "Bearer tok"]);
});

for (const [nome, falha] of [
  ["401", () => json(401)],
  ["503", () => json(503)],
  ["sem rede", rede],
]) {
  test(`consultarAcesso: validar 200 e /eu ${nome} é indisponível, sem DELETE e com a sessão mantida`, async () => {
    comSessao();
    roteiro = [[VALIDAR, validarOk()], [EU, falha()]];
    assert.deepEqual(await credencial.consultarAcesso("tok", "medicina", "sessao"), {
      tipo: "indisponivel",
    });
    sessaoMantida();
  });
}

for (const situacao of ["ativo", "convite_pendente"]) {
  test(`consultarAcesso: UPDATE_PASSWORD em ${situacao} pede a primeira senha sem chamar /eu`, async () => {
    roteiro = [[VALIDAR, validarTemporaria(situacao)]];
    assert.deepEqual(await credencial.consultarAcesso("tok", "enfermagem", "sessao"), {
      tipo: "primeira-senha",
      situacao,
      papel: "enfermagem",
    });
  });
}

// --- entrarComSenha ---

test("entrarComSenha: aceito grava as duas chaves e só depois da decisão", async () => {
  roteiro = [[LOGIN, loginOk()], [VALIDAR, validarOk()], [EU, euOk()]];
  assert.deepEqual(await credencial.entrarComSenha("ana@teste.local", "segredo-1"), { tipo: "estacao" });
  assert.deepEqual(chamadas[0].corpo, { login: "ana@teste.local", senha: "segredo-1" });
  assert.equal(chamadas[0].tipo, "application/json");
  assert.deepEqual(chamadas.map((c) => c.tokenGuardado), [null, null, null]);
  assert.deepEqual([...guardado.keys()].sort(), [
    "todasaude.atendimento.token",
    "todasaude.atendimento.usuario",
  ]);
  assert.equal(sessao.lerToken(), "novo");
  assert.deepEqual(sessao.lerUsuario(), USUARIO);
});

test("entrarComSenha: senha temporária guarda a sessão com primeiraSenha true", async () => {
  roteiro = [[LOGIN, loginOk()], [VALIDAR, validarTemporaria("convite_pendente")]];
  assert.deepEqual(await credencial.entrarComSenha("ana", "temporaria"), { tipo: "primeira-senha" });
  assert.equal(sessao.lerToken(), "novo");
  assert.deepEqual(sessao.lerUsuario(), {
    ...USUARIO,
    situacao: "convite_pendente",
    primeiraSenha: true,
  });
});

for (const [nome, papel, validar, mensagem] of [
  ["papel gestao", "gestao", () => validarOk({ perfil: "admin" }), PERFIL],
  ["papel gestao_unidade", "gestao_unidade", () => validarOk({ perfil: "gestor" }), PERFIL],
  ["papel cidadao", "cidadao", () => json(403, { erro: "sem_permissao" }), PERFIL],
  ["perfil diferente de profissional", "medicina", () => validarOk({ perfil: "paciente" }), PERFIL],
  ["conta bloqueada", "medicina", () => json(403, { erro: "conta_inativa" }), INATIVA],
]) {
  test(`entrarComSenha: ${nome} revoga e não guarda nada`, async () => {
    roteiro = [[LOGIN, loginOk({ papel })], [VALIDAR, validar()], [REVOGAR, json(200)]];
    assert.deepEqual(await credencial.entrarComSenha("ana", "segredo-1"), {
      tipo: "erro",
      mensagem,
      revogacaoPendente: false,
    });
    assert.equal(chamadas[2].autorizacao, "Bearer novo");
    storageVazio();
  });
}

test("entrarComSenha: recusado sem confirmação da revogação avisa que ficou pendente", async () => {
  roteiro = [
    [LOGIN, loginOk({ papel: "gestao" })],
    [VALIDAR, validarOk({ perfil: "admin" })],
    [REVOGAR, rede()],
    [REVOGAR, json(503)],
  ];
  assert.deepEqual(await credencial.entrarComSenha("ana", "segredo-1"), {
    tipo: "erro",
    mensagem: PERFIL,
    revogacaoPendente: true,
  });
  storageVazio();
});

test("entrarComSenha: API fora do ar depois do login revoga o token novo e mantém a sessão anterior", async () => {
  comSessao("antigo");
  roteiro = [[LOGIN, loginOk()], [VALIDAR, json(503)], [REVOGAR, json(200)]];
  assert.deepEqual(await credencial.entrarComSenha("ana", "segredo-1"), {
    tipo: "erro",
    mensagem: SERVICO,
    revogacaoPendente: false,
  });
  assert.equal(chamadas[2].autorizacao, "Bearer novo");
  sessaoMantida("antigo");
});

test("entrarComSenha: com outro token guardado, revoga o anterior depois de guardar o novo", async () => {
  comSessao("antigo");
  roteiro = [[LOGIN, loginOk()], [VALIDAR, validarOk()], [EU, euOk()], [REVOGAR, json(200)]];
  assert.deepEqual(await credencial.entrarComSenha("ana", "segredo-1"), { tipo: "estacao" });
  assert.equal(chamadas[3].autorizacao, "Bearer antigo");
  assert.equal(chamadas[3].tokenGuardado, "novo");
  assert.equal(sessao.lerToken(), "novo");
});

test("entrarComSenha: falha ao revogar o token anterior não desfaz o login", async () => {
  comSessao("antigo");
  roteiro = [
    [LOGIN, loginOk()],
    [VALIDAR, validarOk()],
    [EU, euOk()],
    [REVOGAR, rede()],
    [REVOGAR, rede()],
  ];
  assert.deepEqual(await credencial.entrarComSenha("ana", "segredo-1"), { tipo: "estacao" });
  assert.equal(sessao.lerToken(), "novo");
});

function storageRecusa(chaveRecusada) {
  globalThis.sessionStorage.setItem = (chave, valor) => {
    if (chave === chaveRecusada) throw new DOMException("cheio", "QuotaExceededError");
    guardado.set(chave, valor);
  };
}

for (const [nome, chave] of [["o token", "CHAVE_TOKEN"], ["o usuário", "CHAVE_USUARIO"]]) {
  test(`entrarComSenha: storage que recusa ${nome} revoga a sessão nova e não guarda nada`, async () => {
    storageRecusa(sessao[chave]);
    roteiro = [[LOGIN, loginOk()], [VALIDAR, validarOk()], [EU, euOk()], [REVOGAR, json(200)]];
    assert.deepEqual(await credencial.entrarComSenha("ana", "segredo-1"), {
      tipo: "erro",
      mensagem: SERVICO,
      revogacaoPendente: false,
    });
    assert.equal(chamadas[3].autorizacao, "Bearer novo");
    storageVazio();
  });
}

test("entrarComSenha: storage que recusa o token novo mantém a sessão anterior", async () => {
  comSessao("antigo");
  storageRecusa(sessao.CHAVE_TOKEN);
  roteiro = [[LOGIN, loginOk()], [VALIDAR, validarOk()], [EU, euOk()], [REVOGAR, json(200)]];
  assert.equal((await credencial.entrarComSenha("ana", "segredo-1")).tipo, "erro");
  assert.equal(chamadas[3].autorizacao, "Bearer novo");
  sessaoMantida("antigo");
});

test("entrarComSenha: storage que falha depois de trocar o token revoga a sessão nova e a anterior", async () => {
  comSessao("antigo");
  storageRecusa(sessao.CHAVE_USUARIO);
  roteiro = [
    [LOGIN, loginOk()],
    [VALIDAR, validarOk()],
    [EU, euOk()],
    [REVOGAR, rede()],
    [REVOGAR, rede()],
    [REVOGAR, json(200)],
  ];
  assert.deepEqual(await credencial.entrarComSenha("ana", "segredo-1"), {
    tipo: "erro",
    mensagem: SERVICO,
    revogacaoPendente: true,
  });
  assert.deepEqual(
    chamadas.slice(3).map((c) => c.autorizacao),
    ["Bearer novo", "Bearer novo", "Bearer antigo"],
  );
  storageVazio();
});

for (const [nome, resposta, mensagem] of [
  ["401", () => json(401), "Login ou senha não conferem."],
  ["503", () => json(503), SERVICO],
  ["erro de rede", rede, SERVICO],
  ["timeout", prazoVencido, SERVICO],
  ["200 sem token", () => json(200, { papel: "medicina" }), SERVICO],
  ["200 com token que não é texto", () => loginOk({ token: 42 }), SERVICO],
]) {
  test(`entrarComSenha: login com ${nome} mostra a frase certa e não guarda nada`, async () => {
    roteiro = [[LOGIN, resposta()]];
    const resultado = await credencial.entrarComSenha("ana", "segredo-1");
    assert.equal(resultado.tipo, "erro");
    assert.equal(resultado.mensagem, mensagem);
    storageVazio();
  });
}

// --- trocarPrimeiraSenha ---

test("trocarPrimeiraSenha: 200 apaga a sessão guardada", async () => {
  comSessao();
  roteiro = [[TROCAR, json(200)]];
  assert.deepEqual(await credencial.trocarPrimeiraSenha("senha-nova"), { tipo: "ok" });
  assert.equal(chamadas[0].autorizacao, "Bearer tok");
  assert.equal(chamadas[0].tipo, "application/json");
  assert.deepEqual(chamadas[0].corpo, { senhaNova: "senha-nova" });
  storageVazio();
});

for (const [status, mensagem] of [
  [400, "A senha nova precisa ser diferente da temporária."],
  [409, "Esta conta está sendo atualizada. Tente de novo em instantes."],
]) {
  test(`trocarPrimeiraSenha: ${status} mostra a frase da API e mantém a sessão, sem DELETE`, async () => {
    comSessao();
    roteiro = [[TROCAR, json(status, { mensagem })]];
    assert.deepEqual(await credencial.trocarPrimeiraSenha("senha-nova"), { tipo: "erro", mensagem });
    sessaoMantida();
  });
}

test("trocarPrimeiraSenha: 403 revoga antes de apagar e encerra com a frase da API", async () => {
  comSessao();
  const mensagem = "A senha desta conta já foi trocada.";
  roteiro = [[TROCAR, json(403, { mensagem })], [REVOGAR, json(200)]];
  assert.deepEqual(await credencial.trocarPrimeiraSenha("senha-nova"), {
    tipo: "encerrada",
    mensagem,
    revogacaoPendente: false,
  });
  assert.equal(chamadas[1].autorizacao, "Bearer tok");
  assert.equal(chamadas[1].tokenGuardado, "tok");
  storageVazio();
});

test("trocarPrimeiraSenha: 403 sem mensagem e sem revogação confirmada usa a frase do app", async () => {
  comSessao();
  roteiro = [[TROCAR, json(403)], [REVOGAR, rede()], [REVOGAR, rede()]];
  assert.deepEqual(await credencial.trocarPrimeiraSenha("senha-nova"), {
    tipo: "encerrada",
    mensagem: "Não é possível trocar a senha desta conta. Entre de novo.",
    revogacaoPendente: true,
  });
  storageVazio();
});

for (const [nome, falha] of [
  ["502", () => json(502, { mensagem: "Não foi possível atualizar a senha." })],
  ["erro de rede", rede],
  ["timeout", prazoVencido],
  ["corpo interrompido", () => corpoInterrompido(502)],
]) {
  test(`trocarPrimeiraSenha: ${nome} é incerto, revoga antes de apagar`, async () => {
    comSessao();
    roteiro = [[TROCAR, falha()], [REVOGAR, json(401)]];
    assert.deepEqual(await credencial.trocarPrimeiraSenha("senha-nova"), {
      tipo: "incerto",
      revogacaoPendente: false,
    });
    assert.equal(chamadas[1].autorizacao, "Bearer tok");
    assert.equal(chamadas[1].tokenGuardado, "tok");
    storageVazio();
  });
}

test("trocarPrimeiraSenha: incerto sem revogação confirmada avisa que ficou pendente", async () => {
  comSessao();
  roteiro = [[TROCAR, json(502)], [REVOGAR, json(503)], [REVOGAR, json(503)]];
  assert.deepEqual(await credencial.trocarPrimeiraSenha("senha-nova"), {
    tipo: "incerto",
    revogacaoPendente: true,
  });
  storageVazio();
});

test("trocarPrimeiraSenha: 401 com autenticação 401 termina a sessão, sem DELETE", async () => {
  comSessao();
  roteiro = [[TROCAR, json(401)], [CONFERIR, json(401)]];
  assert.deepEqual(await credencial.trocarPrimeiraSenha("senha-nova"), { tipo: "sessaoTerminou" });
  assert.equal(chamadas[1].autorizacao, "Bearer tok");
  storageVazio();
});

for (const [nome, resposta] of [
  ["200", () => json(200)],
  ["503", () => json(503)],
  ["sem rede", rede],
]) {
  test(`trocarPrimeiraSenha: 401 com autenticação ${nome} mantém a sessão, sem DELETE`, async () => {
    comSessao();
    roteiro = [[TROCAR, json(401)], [CONFERIR, resposta()]];
    assert.deepEqual(await credencial.trocarPrimeiraSenha("senha-nova"), {
      tipo: "erro",
      mensagem: NAO_SALVOU,
    });
    sessaoMantida();
  });
}

test("trocarPrimeiraSenha: sem sessão guardada não chama a rede", async () => {
  assert.deepEqual(await credencial.trocarPrimeiraSenha("senha-nova"), { tipo: "sessaoTerminou" });
});
