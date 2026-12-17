export const ARQUIVOS_CAMPANHA = Symbol("arquivos-campanha");

export type PortasArquivo = {
  guardar(entrada: { chave: string; bytes: Buffer; tipo: string }): Promise<void>;
  apagar(entrada: { chave: string }): Promise<void>;
  ler(entrada: { chave: string }): Promise<{ bytes: Buffer } | null>;
  obter(entrada: { chave: string }): Promise<{ bytes: Buffer; tipo: string } | null>;
};
