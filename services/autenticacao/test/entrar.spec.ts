import { entrar } from "../src/aplicacao/entrar";
import type {
  Conta,
  RepositorioContas,
  RepositorioSessoes,
  Relogio,
  Senhas,
  SessaoGravada,
  Tokens,
} from "../src/portas/repositorios";

const AGORA = new Date("2026-12-14T15:00:00.000Z");
const VALIDADE = 8 * 60 * 60;

function conta(senhaHash = "hash-gestao"): Conta {
  return {
    id: "conta-gestao",
    login: "gestao",
    email: "gestao@todasaude.local",
    nome: "Semente Gestao",
    papel: "gestao",
    senhaHash,
    ativo: true,
    senhaTemporaria: false,
  };
}

function mundo(inicial?: Conta) {
  const contas = new Map<string, Conta>();
  if (inicial) contas.set(inicial.login, inicial);
  const sessoes: { sessao: SessaoGravada; ttl: number }[] = [];
  const repositorioContas: RepositorioContas = {
    porLogin: async (login) => contas.get(login.toLowerCase()) ?? null,
    porEmail: async (email) =>
      [...contas.values()].find((item) => item.email === email.toLowerCase()) ?? null,
    porId: async (id) => [...contas.values()].find((item) => item.id === id) ?? null,
    criar: async (nova) => {
      contas.set(nova.login, nova);
    },
    atualizar: async (nova) => {
      contas.set(nova.login, nova);
    },
    apagar: async (id) => {
      for (const [login, item] of contas) {
        if (item.id === id) contas.delete(login);
      }
    },
  };
  const repositorioSessoes: RepositorioSessoes = {
    gravar: async (sessao, ttlSegundos) => {
      sessoes.push({ sessao, ttl: ttlSegundos });
    },
    ler: async (token) => sessoes.find((item) => item.sessao.token === token)?.sessao ?? null,
    apagar: async (token) => {
      const indice = sessoes.findIndex((item) => item.sessao.token === token);
      if (indice >= 0) sessoes.splice(indice, 1);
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
  const tokens: Tokens = { novo: () => "token-fixo" };
  return { repositorioContas, repositorioSessoes, senhas, relogio, tokens, sessoes };
}

test("senha certa grava a sessão no redis com o prazo do token", async () => {
  const deps = mundo(conta());

  const sessao = await entrar(deps, "gestao", "gestao");

  expect(sessao).toEqual({
    token: "token-fixo",
    contaId: "conta-gestao",
    login: "gestao",
    email: "gestao@todasaude.local",
    nome: "Semente Gestao",
    papel: "gestao",
    expiraEm: new Date(AGORA.getTime() + VALIDADE * 1000).toISOString(),
  });
  expect(deps.sessoes).toEqual([
    {
      sessao: expect.objectContaining({ token: "token-fixo" }),
      ttl: VALIDADE,
    },
  ]);
});

test("e-mail cadastrado entra com a senha da conta", async () => {
  const deps = mundo(conta());

  const sessao = await entrar(deps, "gestao@todasaude.local", "gestao");

  expect(sessao?.login).toBe("gestao");
  expect(deps.sessoes).toHaveLength(1);
});

test("senha errada não grava sessão", async () => {
  const deps = mundo(conta());

  const sessao = await entrar(deps, "gestao", "errada");

  expect(sessao).toBeNull();
  expect(deps.sessoes).toHaveLength(0);
});

test("conta inativa não entra", async () => {
  const deps = mundo({ ...conta(), ativo: false });

  expect(await entrar(deps, "gestao", "gestao")).toBeNull();
  expect(deps.sessoes).toHaveLength(0);
});
