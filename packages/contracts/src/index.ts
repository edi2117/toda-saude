export const servicosCompartilhados = ["postgres", "redis", "kafka", "minio"] as const;

export { corpoSessao } from "./cadastro.ts";
export { corpoCliente, clienteIdOpcional } from "./cliente.ts";
export type { CorpoCliente } from "./cliente.ts";
export { corpoProfissional, corpoProfissionalCriacao } from "./profissional.ts";
export type { CorpoProfissional, CorpoProfissionalCriacao } from "./profissional.ts";
export { corpoProfissionalNovo } from "./cadastro-paciente.ts";
export type { CorpoProfissionalNovo } from "./cadastro-paciente.ts";
export {
  corpoUsuarioComum,
  corpoUsuarioPaciente,
  corpoUsuarioProfissional,
  corpoUsuarioGestao,
  corpoUsuario,
  corpoUsuarioCriacao,
} from "./usuarios.ts";
export type {
  CorpoUsuario,
  CorpoUsuarioCriacao,
  UsuarioLista,
  RespostaCriarUsuario,
} from "./usuarios.ts";
export { corpoCampanha, corpoCampanhaCriacao } from "./campanha.ts";
export type { CorpoCampanha, CorpoCampanhaCriacao } from "./campanha.ts";
export { corpoUnidade, corpoUnidadeCriacao } from "./unidade.ts";
export type { CorpoUnidade, CorpoUnidadeCriacao } from "./unidade.ts";
export {
  corpoConvenioPaciente,
  corpoPaciente,
  corpoPacienteCriacao,
  corpoSituacaoPaciente,
  cpfValidoPaciente,
} from "./paciente.ts";
export type {
  AlergiaPaciente,
  ConvenioPaciente,
  CorpoConvenioPaciente,
  CorpoPaciente,
  CorpoPacienteCriacao,
  CorpoSituacaoPaciente,
  HistoricoFamiliarPaciente,
  MedicamentoPaciente,
  Paciente,
  ProcedimentoPaciente,
  ProntuarioPaciente,
  RegistroClinicoPaciente,
  SinalVitalPaciente,
} from "./paciente.ts";
export {
  DURACOES_AGENDAMENTO,
  ESPECIALIDADES_AGENDAMENTO,
  gerarDatasPeriodo,
  gerarHorariosGrade,
} from "./agendamento.ts";
export type {
  CorpoAgendarPaciente,
  CorpoAtribuirMedicoAgendamento,
  CorpoLoteAgendamento,
  DuracaoAgendamento,
  MedicoAgendamento,
  ResultadoAtribuirMedico,
  ResultadoLoteAgendamento,
  SlotAgendamento,
} from "./agendamento.ts";
