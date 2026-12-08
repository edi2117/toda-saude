export type Ficha = {
  id: string;
  nome: string;
  email: string;
  cbo: string;
  papel: string;
  conselho: string;
  numeroConselho: string;
  ufConselho: string;
  unidade: string;
  equipe: string;
  microarea: string;
  situacao: string;
};

export type ProfissionalGravado = Ficha & {
  usuarioId: string;
  keycloakId: string;
};
