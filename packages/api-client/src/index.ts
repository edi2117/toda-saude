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

export { baixarImagemCampanha, criarCampanha, listarCampanhas } from "./campanhas";
export type { Campanha } from "./campanhas";

export {
  criarUnidade,
  listarUnidades,
  obterUnidade,
  atualizarUnidade,
} from "./unidades";
export type { Unidade } from "./unidades";

export {
  agendarConsulta,
  buscarPacientes,
  cadastrarPacienteRapido,
  cancelarConsulta,
  criarBloqueio,
  listarConsultasDoPaciente,
  listarProfissionaisDaUnidade,
  obterAgenda,
  obterExpediente,
  reagendarConsulta,
  removerBloqueio,
  salvarExpediente,
} from "./atendimento";
export type {
  Agenda,
  Agendamento,
  Bloqueio,
  Configuracao,
  CorpoAgendamento,
  CorpoBloqueio,
  CorpoPacienteRapido,
  Intervalo,
  PacienteAgenda,
  ProfissionalAgenda,
} from "./atendimento";
