import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { portasDaAutenticacao } from "../src/auth/autenticacao.ts";
import { ErroHttp } from "../src/auth/erro.ts";
import { migrar, registrada } from "../src/db/migrate.ts";
import { criarPool } from "../src/db/pool.ts";
import { lerTrustProxy, normalizarOrigem } from "../src/origem.ts";
import { abrirBancoDescartavel } from "./banco-descartavel.ts";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const MIGRACAO = "011_pedido_senha.sql";

let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;
let pool: Pool;

before(async () => {
  banco = await abrirBancoDescartavel("todasaude_ps40_");
  pool = criarPool(banco.url);
  await migrar(pool, raiz);
});

after(async () => {
  await pool?.end();
  await banco?.apagar();
});

function lerFonte(relativo: string): string {
  return readFileSync(path.join(raiz, "services/api", relativo), "utf8");
}

async function tabelas(): Promise<{ pedido: string | null; tentativa: string | null }> {
  const achadas = await pool.query(
    `select to_regclass('public.pedido_senha')::text as pedido,
            to_regclass('public.tentativa_senha')::text as tentativa`,
  );
  return achadas.rows[0];
}

test("migration: migrar duas vezes registra a 011 uma vez, e o down desfaz tudo", async () => {
  await migrar(pool, raiz);
  const linhas = await pool.query(
    "select count(*)::int as n from schema_migracao where nome = $1",
    [MIGRACAO],
  );
  assert.equal(linhas.rows[0].n, 1);
  assert.deepEqual(await tabelas(), { pedido: "pedido_senha", tentativa: "tentativa_senha" });

  await pool.query(lerFonte("db/011_pedido_senha.down.sql"));
  try {
    assert.deepEqual(await tabelas(), { pedido: null, tentativa: null });
    assert.equal(await registrada(pool, MIGRACAO), false);
  } finally {
    // Os outros testes do arquivo usam o mesmo banco.
    await migrar(pool, raiz);
  }
  assert.equal(await registrada(pool, MIGRACAO), true);
});

test("normalizarOrigem: IPv4 inteiro, IPv6 no prefixo /64 e o resto desconhecida", () => {
  const casos: [string | undefined, string][] = [
    ["10.0.0.1", "10.0.0.1"],
    ["::ffff:10.0.0.1", "10.0.0.1"],
    ["::FFFF:0a00:0001", "10.0.0.1"],
    ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"],
    ["2001:db8:1:2:ffff::1", "2001:db8:1:2::/64"],
    ["2001:0DB8:0001:0002::1", "2001:db8:1:2::/64"],
    ["fe80::1%eth0", "fe80:0:0:0::/64"],
    ["::1", "0:0:0:0::/64"],
    [undefined, "desconhecida"],
    ["", "desconhecida"],
    ["não é ip", "desconhecida"],
  ];
  for (const [ip, esperado] of casos) {
    assert.equal(normalizarOrigem(ip), esperado, String(ip));
  }
});

test("lerTrustProxy: só aceita inteiro maior ou igual a 0", () => {
  assert.equal(lerTrustProxy(undefined), 0);
  assert.equal(lerTrustProxy("0"), 0);
  assert.equal(lerTrustProxy("1"), 1);
  for (const invalido of ["", "true", "-1", "1.5"]) {
    assert.throws(
      () => lerTrustProxy(invalido),
      { message: "API_TRUST_PROXY deve ser um inteiro maior ou igual a 0." },
      invalido,
    );
  }
});

test("todo fetch da autenticação tem prazo, e a subida usa lerTrustProxy", () => {
  const autenticacao = lerFonte("src/auth/autenticacao.ts");
  const chamadas = autenticacao.match(/\bfetch\(/g)?.length ?? 0;
  assert.ok(chamadas > 0);
  assert.equal(autenticacao.match(/AbortSignal\.timeout\(/g)?.length, chamadas);
  assert.match(lerFonte("src/main.ts"), /lerTrustProxy\(process\.env\.API_TRUST_PROXY\)/);
});

for (const modo of ["sem resposta", "corpo parado"] as const) {
  test(`prazo estourado, ${modo}: 502, e verificarToken devolve null`, async (t) => {
    const servidor = createServer((_req, res) => {
      if (modo === "sem resposta") return;
      res.writeHead(200, { "content-type": "application/json" });
      res.write("{");
    });
    await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
    t.after(() => {
      servidor.closeAllConnections();
      servidor.close();
    });

    const prazoReal = AbortSignal.timeout.bind(AbortSignal);
    const prazos: number[] = [];
    t.mock.method(AbortSignal, "timeout", (ms: number) => {
      prazos.push(ms);
      return prazoReal(200);
    });
    const { port } = servidor.address() as AddressInfo;
    const portas = portasDaAutenticacao({
      AUTENTICACAO_URL: `http://127.0.0.1:${port}`,
      AUTENTICACAO_CHAVE: "teste",
    });
    const erro502 = (mensagem: string) => (erro: unknown) => {
      assert.ok(erro instanceof ErroHttp);
      assert.equal(erro.status, 502);
      assert.equal(erro.message, mensagem);
      return true;
    };

    await assert.rejects(portas.lerUsuario("x"), erro502("Não foi possível confirmar o login."));
    await assert.rejects(
      portas.definirSenhaTemporaria("x", "senha"),
      erro502("Não foi possível criar o login."),
    );
    assert.equal(await portas.verificarToken("x"), null);
    if (modo === "sem resposta") {
      await assert.rejects(
        portas.definirSenhaDefinitiva("x", "senha"),
        erro502("Não foi possível atualizar a senha."),
      );
    }
    assert.ok(prazos.every((ms) => ms === 10_000));
    assert.equal(prazos.length, modo === "sem resposta" ? 4 : 3);
  });
}
