export { entrar, sair } from "./sessao";

export function urlDaApi(base: string, caminho: string) {
  const raiz = base.replace(/\/$/, "");
  return caminho.startsWith("/") ? `${raiz}${caminho}` : `${raiz}/${caminho}`;
}

export {
  atualizarProfissional,
  baixarFotoProfissional,
  criarProfissional,
  emitirSenhaTemporaria,
  enviarFotoProfissional,
  listarCbos,
  listarProfissionais,
  obterCbo,
  obterProfissional,
  removerFotoProfissional,
} from "./profissionais";
export type {
  CboDerivado,
  CboItem,
  CorpoProfissional,
  FichaProfissional,
  ResumoProfissional,
  Resposta,
} from "./profissionais";

export {
  criarUsuario,
  listarUsuarios,
  inativarUsuario,
} from "./usuarios";
export type {
  UsuarioLista,
  RespostaCriarUsuario,
} from "./usuarios";

export {
  alterarCliente,
  baixarFotoCliente,
  criarCliente,
  listarClientes,
  obterCliente,
} from "./clientes";
export type { Cliente } from "./clientes";

export { baixarImagemCampanha, criarCampanha, listarCampanhas } from "./campanhas";
export type { Campanha } from "./campanhas";

export {
  baixarFotoUnidade,
  criarUnidade,
  listarUnidades,
  obterUnidade,
  atualizarUnidade,
} from "./unidades";
export type { Unidade } from "./unidades";

export {
  alterarSituacaoPaciente,
  atualizarPaciente,
  baixarFotoPaciente,
  criarPaciente,
  emitirSenhaTemporariaPaciente,
  enviarFotoPaciente,
  listarPacientes,
  obterMeuProntuario,
  obterPaciente,
  obterProntuarioPaciente,
  removerFotoPaciente,
  salvarConvenioPaciente,
  semearMeuProntuario,
  semearProntuarioPaciente,
} from "./pacientes";
export type {
  AlergiaPaciente,
  ConvenioPaciente,
  CorpoPacienteCliente,
  HistoricoFamiliarPaciente,
  MedicamentoPaciente,
  Paciente,
  ProcedimentoPaciente,
  ProntuarioPaciente,
  RegistroClinicoPaciente,
  SinalVitalPaciente,
} from "./pacientes";

export {
  agendarPacienteNoSlot,
  atribuirMedicoPeriodo,
  listarMedicosAgendamento,
  listarSlotsAgendamento,
  removerMedicoDoSlot,
  salvarLoteAgendamento,
} from "./agendamentos";
export type {
  CorpoAtribuirMedicoAgendamento,
  CorpoLoteAgendamento,
  MedicoAgendamento,
  ResultadoAtribuirMedico,
  ResultadoLoteAgendamento,
  SlotAgendamento,
} from "./agendamentos";
