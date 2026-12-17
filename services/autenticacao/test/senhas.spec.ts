import "reflect-metadata";
import type { AddressInfo } from "node:net";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { senhasScrypt } from "../src/adaptadores/cripto/scrypt";
import { AppModule } from "../src/app.module";
import type { Conta, Dependencias, SessaoGravada } from "../src/portas/repositorios";

const TEMPORARIA = "temporaria-1";
const NOVA = "senha-nova-1";

test("a senha conferida não guarda o texto original", async () => {
  const hash = await senhasScrypt.gerar("gestao");

  expect(hash.includes("gestao")).toBe(false);
  expect(await senhasScrypt.confere("gestao", hash)).toBe(true);
  expect(await senhasScrypt.confere("errada", hash)).toBe(false);
});

describe("PUT /v1/senha", () => {
  let app: INestApplication;
  let url: string;
  let contas: Map<string, Conta>;
  let sessoes: Map<string, SessaoGravada>;

  function conta(id: string, senhaTemporaria: boolean): Conta {
    return {
      id,
      login: id,
      email: `${id}@teste.local`,
      nome: "Pessoa Teste",
      papel: "enfermagem",
      senhaHash: `hash-${TEMPORARIA}`,
      ativo: true,
      senhaTemporaria,
    };
  }

  beforeEach(async () => {
    contas = new Map([
      ["nova", conta("nova", true)],
      ["antiga", conta("antiga", false)],
    ]);
    sessoes = new Map();
    let emitidos = 0;
    const achar = (criterio: (item: Conta) => boolean) =>
      [...contas.values()].find(criterio) ?? null;
    const deps: Dependencias = {
      repositorioContas: {
        porLogin: async (login) => achar((item) => item.login === login),
        porEmail: async (email) => achar((item) => item.email === email),
        porId: async (id) => contas.get(id) ?? null,
        criar: async (item) => void contas.set(item.id, item),
        atualizar: async (item) => void contas.set(item.id, item),
        apagar: async (id) => void contas.delete(id),
      },
      repositorioSessoes: {
        gravar: async (sessao) => void sessoes.set(sessao.token, sessao),
        ler: async (token) => sessoes.get(token) ?? null,
        apagar: async (token) => void sessoes.delete(token),
        apagarDaConta: async (contaId) => {
          for (const [token, sessao] of sessoes) {
            if (sessao.contaId === contaId) sessoes.delete(token);
          }
        },
      },
      senhas: {
        confere: async (senha, hash) => hash === `hash-${senha}`,
        gerar: async (senha) => `hash-${senha}`,
      },
      relogio: { agora: () => new Date("2026-12-17T12:00:00.000Z") },
      tokens: { novo: () => `token-${(emitidos += 1)}` },
    };
    app = await NestFactory.create(
      AppModule.register({ deps, config: { chaveInterna: "", recuperacaoDireta: false } }),
      { logger: false },
    );
    await app.listen(0, "127.0.0.1");
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    await app.close();
  });

  async function entrar(login: string, senha: string) {
    const resposta = await fetch(`${url}/v1/sessoes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ login, senha }),
    });
    const corpo = (await resposta.json()) as { token?: string };
    return { status: resposta.status, token: corpo.token ?? "" };
  }

  async function trocar(token: string, corpo: Record<string, unknown>) {
    const resposta = await fetch(`${url}/v1/senha`, {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(corpo),
    });
    return { status: resposta.status, corpo: await resposta.json() };
  }

  // Cada pedido também viola as condições seguintes da tabela, para provar a precedência.
  test("sessão inválida responde 401 antes de tudo", async () => {
    expect(await trocar("inexistente", { senhaAtual: "errada", senhaNova: "curta" })).toEqual({
      status: 401,
      corpo: { mensagem: "Sessão inválida." },
    });
  });

  test("conta apagada ou inativa com sessão aberta responde 401", async () => {
    const { token } = await entrar("nova", TEMPORARIA);
    const pedido = { senhaAtual: TEMPORARIA, senhaNova: NOVA };

    contas.set("nova", { ...conta("nova", true), ativo: false });
    expect((await trocar(token, pedido)).status).toBe(401);
    contas.delete("nova");
    expect((await trocar(token, pedido)).status).toBe(401);
  });

  test("conta sem senha temporária responde 409 antes de conferir a senha", async () => {
    const { token } = await entrar("antiga", TEMPORARIA);

    expect(await trocar(token, { senhaAtual: "errada", senhaNova: "curta" })).toEqual({
      status: 409,
      corpo: { mensagem: "A senha desta conta já foi definida." },
    });
  });

  test.each([{ senhaAtual: "errada", senhaNova: "curta" }, {}, { senhaAtual: 1, senhaNova: 2 }])(
    "senha atual que não confere responde 403 antes de olhar a nova: %j",
    async (pedido) => {
      const { token } = await entrar("nova", TEMPORARIA);

      expect(await trocar(token, pedido)).toEqual({
        status: 403,
        corpo: { mensagem: "A senha atual não confere." },
      });
    },
  );

  test.each([7, 129])("senha nova de %i caracteres responde 400", async (tamanho) => {
    const { token } = await entrar("nova", TEMPORARIA);

    expect(await trocar(token, { senhaAtual: TEMPORARIA, senhaNova: "a".repeat(tamanho) })).toEqual({
      status: 400,
      corpo: { mensagem: "A senha nova precisa ter de 8 a 128 caracteres." },
    });
  });

  test("temporária curta repetida recebe a recusa de tamanho, não a de igualdade", async () => {
    contas.set("nova", { ...conta("nova", true), senhaHash: "hash-curta" });
    const { token } = await entrar("nova", "curta");

    expect(await trocar(token, { senhaAtual: "curta", senhaNova: "curta" })).toEqual({
      status: 400,
      corpo: { mensagem: "A senha nova precisa ter de 8 a 128 caracteres." },
    });
  });

  test("senha nova igual à atual responde 400 e nada muda", async () => {
    const { token } = await entrar("nova", TEMPORARIA);

    expect(await trocar(token, { senhaAtual: TEMPORARIA, senhaNova: TEMPORARIA })).toEqual({
      status: 400,
      corpo: { mensagem: "Escolha uma senha diferente da atual." },
    });
    expect(contas.get("nova")).toEqual(conta("nova", true));
    expect(sessoes.has(token)).toBe(true);
  });

  test.each([8, 128])("senha nova de %i caracteres é aceita", async (tamanho) => {
    const { token } = await entrar("nova", TEMPORARIA);

    expect(
      (await trocar(token, { senhaAtual: TEMPORARIA, senhaNova: "a".repeat(tamanho) })).status,
    ).toBe(200);
  });

  test("a troca encerra as sessões da conta, vale a nova e não se repete", async () => {
    const primeira = await entrar("nova", TEMPORARIA);
    const segunda = await entrar("nova", TEMPORARIA);
    const alheia = await entrar("antiga", TEMPORARIA);

    expect(await trocar(primeira.token, { senhaAtual: TEMPORARIA, senhaNova: NOVA })).toEqual({
      status: 200,
      corpo: { ok: true },
    });
    expect(contas.get("nova")?.senhaTemporaria).toBe(false);
    expect(sessoes.has(primeira.token)).toBe(false);
    expect(sessoes.has(segunda.token)).toBe(false);
    expect(sessoes.has(alheia.token)).toBe(true);

    expect((await entrar("nova", TEMPORARIA)).status).toBe(401);
    const depois = await entrar("nova", NOVA);
    expect(depois.status).toBe(201);
    expect(await trocar(depois.token, { senhaAtual: NOVA, senhaNova: "outra-senha-2" })).toEqual({
      status: 409,
      corpo: { mensagem: "A senha desta conta já foi definida." },
    });
  });
});
