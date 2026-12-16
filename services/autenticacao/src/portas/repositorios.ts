export type Conta = {
  id: string;
  login: string;
  email: string;
  nome: string;
  papel: string;
  senhaHash: string;
  ativo: boolean;
  senhaTemporaria: boolean;
};

export type SessaoGravada = {
  token: string;
  contaId: string;
  login: string;
  email: string;
  nome: string;
  papel: string;
  expiraEm: string;
};

export type RepositorioContas = {
  porLogin(login: string): Promise<Conta | null>;
  porEmail(email: string): Promise<Conta | null>;
  porId(id: string): Promise<Conta | null>;
  criar(conta: Conta): Promise<void>;
  atualizar(conta: Conta): Promise<void>;
  apagar(id: string): Promise<void>;
};

export type RepositorioSessoes = {
  gravar(sessao: SessaoGravada, ttlSegundos: number): Promise<void>;
  ler(token: string): Promise<SessaoGravada | null>;
  apagar(token: string): Promise<void>;
  apagarDaConta(contaId: string): Promise<void>;
};

export type Senhas = {
  confere(senha: string, hash: string): Promise<boolean>;
  gerar(senha: string): Promise<string>;
};

export type Relogio = {
  agora(): Date;
};

export type Tokens = {
  novo(): string;
};

export type Dependencias = {
  repositorioContas: RepositorioContas;
  repositorioSessoes: RepositorioSessoes;
  senhas: Senhas;
  relogio: Relogio;
  tokens: Tokens;
};

export const VALIDADE_SEGUNDOS = 8 * 60 * 60;
