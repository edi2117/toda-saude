export const ARQUIVOS_PROFISSIONAL = Symbol("arquivos-profissional");

export type PortasArquivo = {
  guardar(entrada: { chave: string; bytes: Buffer; tipo: string }): Promise<void>;
  apagar(entrada: { chave: string }): Promise<void>;
  obter(entrada: { chave: string }): Promise<{ bytes: Buffer; tipo: string } | null>;
};
