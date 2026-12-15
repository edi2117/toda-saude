export type IdentidadeToken = {
  sub: string;
  email?: string;
  name?: string;
  preferredUsername?: string;
  realmRoles?: string[];
};

export type UsuarioAdmin = {
  email?: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  realmRoles: string[];
};

export type NovoLogin = {
  username: string;
  email: string;
  nome: string;
  papel: string;
  senha: string;
};

export type AtualizacaoLogin = {
  id: string;
  email: string;
  username: string;
  papelAnterior: string;
  papelNovo: string;
};

export type PortasKeycloak = {
  verificarToken(token: string): Promise<IdentidadeToken | null>;
  lerUsuario(sub: string): Promise<UsuarioAdmin>;
  criarUsuario(login: NovoLogin): Promise<{ id: string }>;
  apagarUsuario(id: string): Promise<void>;
  atualizarLogin(pedido: AtualizacaoLogin): Promise<void>;
  definirSenhaTemporaria(id: string, senha: string): Promise<void>;
  lerAcoesRequeridas(id: string): Promise<string[]>;
};

export const POOL = "todasaude.pool";
export const PORTAS = "todasaude.portas";
