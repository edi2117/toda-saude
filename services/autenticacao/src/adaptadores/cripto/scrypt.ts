import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Senhas } from "../../portas/repositorios";

const derivar = promisify(scrypt);

export const senhasScrypt: Senhas = {
  async gerar(senha) {
    const sal = randomBytes(16);
    const hash = (await derivar(senha, sal, 32)) as Buffer;
    return `scrypt$${sal.toString("base64url")}$${hash.toString("base64url")}`;
  },
  async confere(senha, gravado) {
    const [algo, sal, hash] = gravado.split("$");
    if (algo !== "scrypt" || !sal || !hash) return false;
    const calculado = (await derivar(senha, Buffer.from(sal, "base64url"), 32)) as Buffer;
    const esperado = Buffer.from(hash, "base64url");
    if (calculado.length !== esperado.length) return false;
    return timingSafeEqual(calculado, esperado);
  },
};
