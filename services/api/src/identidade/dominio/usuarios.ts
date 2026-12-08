export type UsuarioSessao = {
  id: string;
  tipo: string;
  email: string;
  situacao: string;
};

export type ProfissionalDaSessao = {
  id: string;
  papel: string;
};

export type PortaUsuarios = {
  garantirAdministrador(sub: string, email: string, nome: string): Promise<string>;
  buscarSessao(sub: string): Promise<UsuarioSessao | null>;
  buscarProfissional(usuarioId: string): Promise<ProfissionalDaSessao | null>;
  ativarSeConvitePendente(usuarioId: string): Promise<boolean>;
  auditar(entrada: {
    autorId: string;
    fichaId: string;
    acao: "criar" | "editar";
    campo: string | null;
    anterior: string | null;
    novo: string | null;
  }): Promise<void>;
};
