import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { entrar, sair } from "../../../packages/api-client/src/sessao.ts";

test("entrar envia e-mail e senha para a sessão", async () => {
  let method = "";
  let url = "";
  let corpo: unknown = null;
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    method = req.method ?? "";
    url = req.url ?? "";
    corpo = JSON.parse(Buffer.concat(chunks).toString());
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ papel: "cidadao" }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const endereco = server.address() as AddressInfo;
  try {
    const resposta = await entrar(`http://127.0.0.1:${endereco.port}`, "ana@exemplo.com", "segredo");
    assert.equal(method, "POST");
    assert.equal(url, "/v1/sessao");
    assert.deepEqual(corpo, { email: "ana@exemplo.com", senha: "segredo" });
    assert.deepEqual(resposta, { status: 200, corpo: { papel: "cidadao" } });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("sair apaga a sessão", async () => {
  let method = "";
  let url = "";
  const server = createServer((req, res) => {
    method = req.method ?? "";
    url = req.url ?? "";
    res.writeHead(204);
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const endereco = server.address() as AddressInfo;
  try {
    const status = await sair(`http://127.0.0.1:${endereco.port}`);
    assert.equal(method, "DELETE");
    assert.equal(url, "/v1/sessao");
    assert.equal(status, 204);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("entrar sem API avisa que ela não respondeu", async () => {
  const server = createServer((_req, res) => {
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const endereco = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  const resposta = await entrar(`http://127.0.0.1:${endereco.port}`, "ana@exemplo.com", "segredo");
  assert.deepEqual(resposta, {
    status: 0,
    corpo: { mensagem: "A API ainda não respondeu." },
  });
});
