// @ts-nocheck — o runner exige o sufixo .ts; o tsconfig deste app não liga allowImportingTsExtensions.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { oficioInicial } from "../app/estacao/demo.ts";
import {
  CHAVE_TOKEN,
  CHAVE_USUARIO,
  decidirAcesso,
  decidirPorValidar,
  deveReconsultar,
  enderecoDaRecusa,
  esquecerSessao,
  estadoGuardado,
  lerToken,
  lerUsuario,
} from "../app/sessao.ts";

const RECUSAR_PERFIL = { tipo: "recusar", motivo: "perfil" };
const RECUSAR_INATIVA = { tipo: "recusar", motivo: "inativa" };
const INDISPONIVEL = { tipo: "indisponivel" };

const MEDICA = {
  nome: "Ana Souza",
  email: "ana@example.com",
  papel: "medicina",
  situacao: "ativo",
  primeiraSenha: false,
};

const storageOriginal = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
let guardado;

beforeEach(() => {
  guardado = new Map();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (chave) => guardado.get(chave) ?? null,
      setItem: (chave, valor) => guardado.set(chave, String(valor)),
      removeItem: (chave) => guardado.delete(chave),
    },
  });
});

afterEach(() => {
  if (storageOriginal) Object.defineProperty(globalThis, "sessionStorage", storageOriginal);
  else delete globalThis.sessionStorage;
});

function validar(corpo = {}) {
  return {
    status: 200,
    corpo: { perfil: "profissional", situacao: "ativo", acoesRequeridas: [], ...corpo },
  };
}

function eu(corpo = {}) {
  return { status: 200, corpo: { situacao: "ativo", papel: "medicina", ...corpo } };
}

/** As regras 1 a 5 valem nas duas funções, qualquer que seja a resposta de /eu. */
function decideSemOlharEu(papelConta, respostaValidar, esperado) {
  assert.deepEqual(decidirPorValidar(papelConta, respostaValidar), esperado);
  assert.deepEqual(decidirAcesso(papelConta, respostaValidar, eu()), esperado);
  assert.deepEqual(decidirAcesso(papelConta, respostaValidar, null), esperado);
}

test("regra 1: papel fora dos clínicos é recusado por perfil", () => {
  for (const papel of ["gestao", "gestao_unidade", "cidadao", "", null, undefined]) {
    decideSemOlharEu(papel, validar(), RECUSAR_PERFIL);
  }
});

test("regra 2: validar com 401 recusa por perfil", () => {
  decideSemOlharEu("medicina", { status: 401, corpo: { erro: "credenciais" } }, RECUSAR_PERFIL);
});

test("regra 2: validar com 403 separa conta inativa de falta de permissão", () => {
  decideSemOlharEu("medicina", { status: 403, corpo: { erro: "conta_inativa" } }, RECUSAR_INATIVA);
  decideSemOlharEu("medicina", { status: 403, corpo: { erro: "sem_permissao" } }, RECUSAR_PERFIL);
  decideSemOlharEu("medicina", { status: 403, corpo: null }, RECUSAR_PERFIL);
});

test("regra 2: validar com outro status é indisponibilidade, não recusa", () => {
  for (const status of [500, 502, 503, 404]) {
    decideSemOlharEu("medicina", { status, corpo: null }, INDISPONIVEL);
  }
});

test("regra 3: perfil diferente de profissional é recusado", () => {
  for (const perfil of ["admin", "gestor", "paciente", undefined]) {
    decideSemOlharEu("medicina", validar({ perfil }), RECUSAR_PERFIL);
  }
});

test("regra 4: situação fora de ativo e convite_pendente é conta inativa", () => {
  for (const situacao of ["bloqueado", undefined]) {
    decideSemOlharEu("medicina", validar({ situacao }), RECUSAR_INATIVA);
  }
});

test("regra 5: UPDATE_PASSWORD leva à primeira senha sem olhar /eu", () => {
  for (const situacao of ["convite_pendente", "ativo"]) {
    const resposta = validar({ situacao, acoesRequeridas: ["UPDATE_PASSWORD"] });
    const esperado = { tipo: "primeira-senha", situacao, papel: "enfermagem" };
    decideSemOlharEu("enfermagem", resposta, esperado);
    assert.deepEqual(decidirAcesso("enfermagem", resposta, { status: 403, corpo: null }), esperado);
  }
});

test("decidirPorValidar devolve null quando falta olhar /eu", () => {
  assert.equal(decidirPorValidar("medicina", validar()), null);
  assert.equal(decidirPorValidar("medicina", validar({ situacao: "convite_pendente" })), null);
});

test("regra 6: /eu sem resposta, com 5xx ou com 401 é indisponibilidade", () => {
  assert.deepEqual(decidirAcesso("medicina", validar(), null), INDISPONIVEL);
  for (const status of [503, 500, 401, 404]) {
    assert.deepEqual(decidirAcesso("medicina", validar(), { status, corpo: null }), INDISPONIVEL);
  }
});

test("regra 6: /eu com 403 recusa por perfil", () => {
  assert.deepEqual(
    decidirAcesso("medicina", validar(), { status: 403, corpo: null }),
    RECUSAR_PERFIL,
  );
});

test("regra 7: /eu sem situação ativa ou sem papel clínico recusa por perfil", () => {
  const convite = validar({ situacao: "convite_pendente" });
  assert.deepEqual(
    decidirAcesso("medicina", convite, eu({ situacao: "convite_pendente" })),
    RECUSAR_PERFIL,
  );
  assert.deepEqual(decidirAcesso("medicina", validar(), eu({ papel: "gestao" })), RECUSAR_PERFIL);
});

test("regra 8: profissional ativo abre a estação com o papel de /eu", () => {
  for (const papel of ["medicina", "enfermagem", "odontologia", "apoio"]) {
    assert.deepEqual(decidirAcesso("medicina", validar(), eu({ papel })), {
      tipo: "estacao",
      situacao: "ativo",
      papel,
    });
  }
});

test("oficioInicial segue o papel da conta e cai em médico no que não conhece", () => {
  assert.equal(oficioInicial("medicina"), "medico");
  assert.equal(oficioInicial("enfermagem"), "enfermeiro");
  assert.equal(oficioInicial("apoio"), "assistente_social");
  assert.equal(oficioInicial("odontologia"), "medico");
  for (const estranho of ["gestao", "", null, undefined, 7]) {
    assert.equal(oficioInicial(estranho), "medico");
  }
});

test("esquecerSessao com outro token guardado não remove nada", () => {
  guardado.set(CHAVE_TOKEN, "b");
  guardado.set(CHAVE_USUARIO, JSON.stringify(MEDICA));

  esquecerSessao("a");
  assert.equal(lerToken(), "b");
  assert.deepEqual(lerUsuario(), MEDICA);

  esquecerSessao("b");
  assert.equal(guardado.size, 0);
});

test("estadoGuardado separa sessão ausente, órfã e aproveitável", () => {
  assert.equal(estadoGuardado(null, null), "nenhuma");
  assert.equal(estadoGuardado("t", null), "orfa");
  assert.equal(estadoGuardado("t", { ...MEDICA, papel: "gestao" }), "orfa");
  assert.equal(estadoGuardado("t", MEDICA), "ok");
});

test("CA3/CA5: a recusa leva a /entrar com o motivo e a saída pendente", () => {
  assert.equal(enderecoDaRecusa("perfil", true), "/entrar?motivo=sessao");
  assert.equal(enderecoDaRecusa("inativa", true), "/entrar?motivo=inativa");
  assert.equal(enderecoDaRecusa("perfil", false), "/entrar?motivo=sessao&saida=pendente");
  assert.equal(enderecoDaRecusa("inativa", false), "/entrar?motivo=inativa&saida=pendente");
});

test("CA5: só reconsulta com a aba visível, a estação pronta, sem consulta em curso e depois do intervalo", () => {
  const momento = {
    visivel: true,
    pronto: true,
    emCurso: false,
    desdeUltimaMs: 60_001,
    intervaloMs: 60_000,
  };
  assert.equal(deveReconsultar(momento), true);
  assert.equal(deveReconsultar({ ...momento, visivel: false }), false);
  assert.equal(deveReconsultar({ ...momento, pronto: false }), false);
  assert.equal(deveReconsultar({ ...momento, emCurso: true }), false);
  assert.equal(deveReconsultar({ ...momento, desdeUltimaMs: 60_000 }), false);
});
