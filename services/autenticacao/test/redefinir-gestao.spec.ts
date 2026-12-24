import { HttpException } from "@nestjs/common";
import { ContasController } from "../src/adaptadores/http/contas.controller";
import { SessoesController } from "../src/adaptadores/http/sessoes.controller";
import { entrar } from "../src/aplicacao/entrar";
import type {
  Conta,
  Dependencias,
  Relogio,
  RepositorioContas,
  RepositorioSessoes,
  Senhas,
  SessaoGravada,
  Tokens,
} from "../src/portas/repositorios";

const AGORA = new Date("2026-12-23T15:00:00.000Z");
const CHAVE_INTERNA = "chave-teste-interna";

function criarConta(parcial: Partial<Conta> & Pick<Conta, "id" | "login" | "papel">): Conta {
  return {
    email: `${parcial.login}@todasaude.local`,
    nome: parcial.login,
    senhaHash: "hash-SenhaTemp1",
    ativo: true,
    senhaTemporaria: true,
    ...parcial,
  };
}

function criarAmbiente(iniciais: Conta[]) {
  const contas = new Map<string, Conta>();
  for (const c of iniciais) contas.set(c.login, { ...c });
  const sessoes: { sessao: SessaoGravada; ttl: number }[] = [];

  const repositorioContas: RepositorioContas = {
    porLogin: async (login) => {
      const limpo = login.toLowerCase();
      return (
        contas.get(limpo) ??
        [...contas.values()].find((item) => item.email === limpo) ??
        null
      );
    },
    porEmail: async (email) =>
      [...contas.values()].find((item) => item.email === email.toLowerCase()) ?? null,
    porId: async (id) => [...contas.values()].find((item) => item.id === id) ?? null,
    criar: async (nova) => {
      contas.set(nova.login, nova);
    },
    atualizar: async (nova) => {
      for (const [k, v] of contas) {
        if (v.id === nova.id) contas.delete(k);
      }
      contas.set(nova.login, nova);
    },
    apagar: async (id) => {
      for (const [k, v] of contas) {
        if (v.id === id) contas.delete(k);
      }
    },
  };

  const repositorioSessoes: RepositorioSessoes = {
    gravar: async (sessao, ttlSegundos) => {
      sessoes.push({ sessao, ttl: ttlSegundos });
    },
    ler: async (token) => sessoes.find((item) => item.sessao.token === token)?.sessao ?? null,
    apagar: async (token) => {
      const idx = sessoes.findIndex((item) => item.sessao.token === token);
      if (idx >= 0) sessoes.splice(idx, 1);
    },
    apagarDaConta: async (contaId) => {
      for (let i = sessoes.length - 1; i >= 0; i -= 1) {
        if (sessoes[i].sessao.contaId === contaId) sessoes.splice(i, 1);
      }
    },
  };

  const senhas: Senhas = {
    confere: async (senha, hash) => hash === `hash-${senha}`,
    gerar: async (senha) => `hash-${senha}`,
  };
  const relogio: Relogio = { agora: () => AGORA };
  const tokens: Tokens = { novo: () => `tok-${sessoes.length + 1}` };
  const deps: Dependencias = {
    repositorioContas,
    repositorioSessoes,
    senhas,
    relogio,
    tokens,
  };
  const config = { chaveInterna: CHAVE_INTERNA, recuperacaoDireta: true };
  const sessoesCtrl = new SessoesController(deps, config);
  const contasCtrl = new ContasController(deps, config);
  return { deps, contas, sessoes, sessoesCtrl, contasCtrl };
}

async function esperarHttpException(acao: () => Promise<unknown>): Promise<HttpException> {
  try {
    await acao();
  } catch (erro) {
    expect(erro).toBeInstanceOf(HttpException);
    return erro as HttpException;
  }
  throw new Error("Esperava HttpException, mas a chamada resolveu.");
}

test("POST /v1/senha/redefinir recusa conta gestao com 401 e preserva senha antiga", async () => {
  const { deps, sessoesCtrl } = criarAmbiente([
    criarConta({ id: "c-admin", login: "admin", papel: "gestao", senhaHash: "hash-SenhaAntiga1", senhaTemporaria: false }),
  ]);

  const erro = await esperarHttpException(() =>
    sessoesCtrl.redefinir({ login: "admin", senha: "NovaSenhaValida1" }),
  );

  expect(erro.getStatus()).toBe(401);
  expect(erro.getResponse()).toEqual({ mensagem: "Login ou senha não conferem." });
  expect(await entrar(deps, "admin", "SenhaAntiga1")).not.toBeNull();
  expect(await entrar(deps, "admin", "NovaSenhaValida1")).toBeNull();
});

test("POST /v1/senha/redefinir recusa conta gestao_unidade com 401 e preserva senha antiga", async () => {
  const { deps, sessoesCtrl } = criarAmbiente([
    criarConta({ id: "c-gestor", login: "gestor1", papel: "gestao_unidade", senhaHash: "hash-SenhaGestor1", senhaTemporaria: false }),
  ]);

  const erro = await esperarHttpException(() =>
    sessoesCtrl.redefinir({ login: "gestor1", senha: "NovaSenhaValida1" }),
  );

  expect(erro.getStatus()).toBe(401);
  expect(erro.getResponse()).toEqual({ mensagem: "Login ou senha não conferem." });
  expect(await entrar(deps, "gestor1", "SenhaGestor1")).not.toBeNull();
  expect(await entrar(deps, "gestor1", "NovaSenhaValida1")).toBeNull();
});

test.each(["medicina", "enfermagem", "odontologia", "apoio", "profissional"])(
  "POST /v1/senha/redefinir recusa papel %s com 401 e preserva a senha temporária",
  async (papel) => {
    const { deps, contas, sessoesCtrl } = criarAmbiente([
      criarConta({ id: "c-prof", login: "prof1", papel, senhaHash: "hash-TempProf1", senhaTemporaria: true }),
    ]);

    const erro = await esperarHttpException(() =>
      sessoesCtrl.redefinir({ login: "prof1", senha: "SenhaProfNova1" }),
    );

    expect(erro.getStatus()).toBe(401);
    expect(erro.getResponse()).toEqual({ mensagem: "Login ou senha não conferem." });
    expect(contas.get("prof1")?.senhaTemporaria).toBe(true);
    expect(await entrar(deps, "prof1", "TempProf1")).not.toBeNull();
    expect(await entrar(deps, "prof1", "SenhaProfNova1")).toBeNull();
  },
);

test("POST /v1/senha/redefinir com paciente em senha temporária grava senha nova e limpa marca", async () => {
  const { deps, contas, sessoesCtrl } = criarAmbiente([
    criarConta({ id: "c-pac", login: "pac1", papel: "cidadao", senhaHash: "hash-TempPac1", senhaTemporaria: true }),
  ]);

  const res = await sessoesCtrl.redefinir({ login: "pac1", senha: "SenhaPacNova1" });

  expect(res).toEqual({ ok: true });
  expect(contas.get("pac1")?.senhaTemporaria).toBe(false);
  expect(await entrar(deps, "pac1", "SenhaPacNova1")).not.toBeNull();
  expect(await entrar(deps, "pac1", "TempPac1")).toBeNull();
});

test("PUT /v1/contas/:id/senha com temporaria=false e mesma senha temporária responde 400 senha_repetida sem apagar sessões", async () => {
  const { deps, contas, sessoes, contasCtrl } = criarAmbiente([
    criarConta({ id: "c-gestor", login: "gestor1", papel: "gestao_unidade", senhaHash: "hash-TempGestor1", senhaTemporaria: true }),
  ]);
  await entrar(deps, "gestor1", "TempGestor1");
  expect(sessoes).toHaveLength(1);

  const erro = await esperarHttpException(() =>
    contasCtrl.senha(CHAVE_INTERNA, "c-gestor", { senha: "TempGestor1", temporaria: false }),
  );

  expect(erro.getStatus()).toBe(400);
  expect(erro.getResponse()).toEqual({
    mensagem: "A senha nova precisa ser diferente da temporária.",
    codigo: "senha_repetida",
  });
  expect(contas.get("gestor1")?.senhaTemporaria).toBe(true);
  expect(sessoes).toHaveLength(1);
});

test("PUT /v1/contas/:id/senha com temporaria=false e senha diferente grava, limpa marca e apaga sessões", async () => {
  const { deps, contas, sessoes, contasCtrl } = criarAmbiente([
    criarConta({ id: "c-gestor", login: "gestor1", papel: "gestao_unidade", senhaHash: "hash-TempGestor1", senhaTemporaria: true }),
  ]);
  await entrar(deps, "gestor1", "TempGestor1");
  expect(sessoes).toHaveLength(1);

  const res = await contasCtrl.senha(CHAVE_INTERNA, "c-gestor", {
    senha: "SenhaDefinitiva1",
    temporaria: false,
  });

  expect(res).toEqual({ ok: true });
  expect(contas.get("gestor1")?.senhaTemporaria).toBe(false);
  expect(sessoes).toHaveLength(0);
  expect(await entrar(deps, "gestor1", "SenhaDefinitiva1")).not.toBeNull();
});

test("POST /v1/senha/redefinir de paciente ainda temporário com mesma senha responde 400 senha_repetida", async () => {
  const { contas, sessoesCtrl } = criarAmbiente([
    criarConta({ id: "c-pac", login: "pac1", papel: "cidadao", senhaHash: "hash-TempPac1", senhaTemporaria: true }),
  ]);

  const erro = await esperarHttpException(() =>
    sessoesCtrl.redefinir({ login: "pac1", senha: "TempPac1" }),
  );

  expect(erro.getStatus()).toBe(400);
  expect(erro.getResponse()).toEqual({
    mensagem: "A senha nova precisa ser diferente da temporária.",
    codigo: "senha_repetida",
  });
  expect(contas.get("pac1")?.senhaTemporaria).toBe(true);
});

test("POST /v1/senha/redefinir recusa senha de 4 a 7 caracteres ou acima de 128 com 400 e preserva senha antiga", async () => {
  const { deps, sessoesCtrl } = criarAmbiente([
    criarConta({ id: "c-pac", login: "pac1", papel: "cidadao", senhaHash: "hash-SenhaValida1", senhaTemporaria: false }),
  ]);

  for (const senhaInvalida of ["1234", "1234567", "a".repeat(129)]) {
    const erro = await esperarHttpException(() =>
      sessoesCtrl.redefinir({ login: "pac1", senha: senhaInvalida }),
    );
    expect(erro.getStatus()).toBe(400);
    expect(erro.getResponse()).toEqual({
      mensagem: "A senha nova precisa ter de 8 a 128 caracteres.",
    });
  }

  expect(await entrar(deps, "pac1", "SenhaValida1")).not.toBeNull();
});

test("PUT /v1/contas/:id/senha com temporaria=true e mesma senha continua gravando", async () => {
  const { contas, contasCtrl } = criarAmbiente([
    criarConta({ id: "c-gestor", login: "gestor1", papel: "gestao_unidade", senhaHash: "hash-TempGestor1", senhaTemporaria: true }),
  ]);

  const res = await contasCtrl.senha(CHAVE_INTERNA, "c-gestor", {
    senha: "TempGestor1",
    temporaria: true,
  });

  expect(res).toEqual({ ok: true });
  expect(contas.get("gestor1")?.senhaTemporaria).toBe(true);
});
