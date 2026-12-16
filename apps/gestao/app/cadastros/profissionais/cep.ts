export type EnderecoCep = {
  logradouro: string;
  bairro: string;
  municipio: string;
  uf: string;
};

export function enderecoViaCep(json: unknown): EnderecoCep | null {
  if (!json || typeof json !== "object") return null;
  const corpo = json as Record<string, unknown>;
  if (corpo.erro === true) return null;
  if (typeof corpo.logradouro !== "string" || typeof corpo.uf !== "string") return null;
  return {
    logradouro: corpo.logradouro,
    bairro: typeof corpo.bairro === "string" ? corpo.bairro : "",
    municipio: typeof corpo.localidade === "string" ? corpo.localidade : "",
    uf: corpo.uf,
  };
}
