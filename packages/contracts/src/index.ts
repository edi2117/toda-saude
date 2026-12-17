export const servicosCompartilhados = ["postgres", "redis", "kafka", "minio"] as const;

export { corpoSessao } from "./cadastro.ts";
export { corpoProfissional } from "./profissional.ts";
export type { CorpoProfissional } from "./profissional.ts";
export { corpoCampanha } from "./campanha.ts";
export type { CorpoCampanha } from "./campanha.ts";
export { corpoUnidade } from "./unidade.ts";
export type { CorpoUnidade } from "./unidade.ts";
export {
  corpoAgendamento,
  corpoBloqueio,
  corpoCancelamento,
  corpoExpediente,
  corpoPacienteRapido,
  corpoReagendamento,
} from "./agenda.ts";
export type {
  CorpoAgendamento,
  CorpoBloqueio,
  CorpoCancelamento,
  CorpoExpediente,
  CorpoPacienteRapido,
  CorpoReagendamento,
} from "./agenda.ts";
