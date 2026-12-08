export { entrar, sair } from "./sessao";

export function urlDaApi(base: string, caminho: string) {
  const raiz = base.replace(/\/$/, "");
  return caminho.startsWith("/") ? `${raiz}${caminho}` : `${raiz}/${caminho}`;
}
