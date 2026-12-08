export function urlDaApi(base: string, caminho: string) {
  const raiz = base.replace(/\/$/, "");
  return caminho.startsWith("/") ? `${raiz}${caminho}` : `${raiz}/${caminho}`;
}

export {
  atualizarProfissional,
  criarProfissional,
  emitirSenhaTemporaria,
  listarCbos,
  listarProfissionais,
  obterCbo,
  obterProfissional,
} from "./profissionais";
export type {
  CboDerivado,
  CboItem,
  CorpoProfissional,
  FichaProfissional,
  Resposta,
} from "./profissionais";
export { entrar, sair } from "./sessao";
export type { CorpoSessao, RespostaSessao } from "./sessao";
