export const servicosCompartilhados = ["postgres", "redis", "kafka", "minio"] as const;

export { corpoSessao } from "./cadastro.ts";
export { corpoProfissional } from "./profissional.ts";
export type { CorpoProfissional } from "./profissional.ts";
export { corpoProfissionalNovo } from "./cadastro-paciente.ts";
export type { CorpoProfissionalNovo } from "./cadastro-paciente.ts";
export {
  corpoUsuarioComum,
  corpoUsuarioPaciente,
  corpoUsuarioProfissional,
  corpoUsuarioGestao,
  corpoUsuario,
} from "./usuarios.ts";
export type {
  CorpoUsuario,
  UsuarioLista,
  RespostaCriarUsuario,
} from "./usuarios.ts";
export { corpoCampanha } from "./campanha.ts";
export type { CorpoCampanha } from "./campanha.ts";
export { corpoUnidade } from "./unidade.ts";
export type { CorpoUnidade } from "./unidade.ts";
export {
  corpoConvenioPaciente,
  corpoPaciente,
  corpoSituacaoPaciente,
  cpfValidoPaciente,
} from "./paciente.ts";
export type {
  AlergiaPaciente,
  ConvenioPaciente,
  CorpoConvenioPaciente,
  CorpoPaciente,
  CorpoSituacaoPaciente,
  HistoricoFamiliarPaciente,
  MedicamentoPaciente,
  Paciente,
  ProcedimentoPaciente,
  ProntuarioPaciente,
  RegistroClinicoPaciente,
  SinalVitalPaciente,
} from "./paciente.ts";
