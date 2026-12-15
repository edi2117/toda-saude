import { senhasScrypt } from "../src/adaptadores/cripto/scrypt";

test("a senha conferida não guarda o texto original", async () => {
  const hash = await senhasScrypt.gerar("gestao");

  expect(hash.includes("gestao")).toBe(false);
  expect(await senhasScrypt.confere("gestao", hash)).toBe(true);
  expect(await senhasScrypt.confere("errada", hash)).toBe(false);
});
