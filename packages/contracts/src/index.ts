export const servicosCompartilhados = ["postgres", "redis", "kafka", "minio"] as const;

export { corpoSessao } from "./cadastro.ts";
export { corpoProfissional } from "./profissional.ts";
export type { CorpoProfissional } from "./profissional.ts";
export { corpoCampanha } from "./campanha.ts";
export type { CorpoCampanha } from "./campanha.ts";
