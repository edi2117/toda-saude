export { entrar, sair } from "./sessao";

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
