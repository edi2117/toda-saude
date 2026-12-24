import { isIP } from "node:net";

const DESCONHECIDA = "desconhecida";

export function normalizarOrigem(ip: string | undefined): string {
  const semZona = (ip ?? "").trim().split("%")[0];
  const versao = isIP(semZona);
  if (versao === 4) return semZona;
  if (versao !== 6) return DESCONHECIDA;

  const partes = expandirIpv6(semZona);
  const mapeado = partes.slice(0, 5).every((parte) => parte === 0) && partes[5] === 0xffff;
  if (mapeado) {
    return [partes[6] >> 8, partes[6] & 0xff, partes[7] >> 8, partes[7] & 0xff].join(".");
  }
  const prefixo = partes.slice(0, 4).map((parte) => parte.toString(16));
  return `${prefixo.join(":")}::/64`;
}

/** Recebe um IPv6 já validado por `isIP` e devolve as oito partes de 16 bits. */
function expandirIpv6(ip: string): number[] {
  const [antes, depois] = ip.split("::");
  const inicio = lerPartes(antes);
  if (depois === undefined) return inicio;
  const fim = lerPartes(depois);
  const zeros = new Array<number>(8 - inicio.length - fim.length).fill(0);
  return [...inicio, ...zeros, ...fim];
}

function lerPartes(trecho: string): number[] {
  if (!trecho) return [];
  return trecho.split(":").flatMap((parte) => {
    if (!parte.includes(".")) return [Number.parseInt(parte, 16)];
    const [a, b, c, d] = parte.split(".").map(Number);
    return [(a << 8) | b, (c << 8) | d];
  });
}

export function lerTrustProxy(valor: string | undefined): number {
  if (valor === undefined) return 0;
  if (!/^\d+$/.test(valor)) {
    throw new Error("API_TRUST_PROXY deve ser um inteiro maior ou igual a 0.");
  }
  return Number(valor);
}
