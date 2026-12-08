import type { ProfissionalGravado } from "./ficha.ts";

export type NovoProfissional = {
  usuarioId: string;
  profissionalId: string;
  loginId: string;
  email: string;
  nome: string;
  cbo: string;
  papel: string;
  conselho: string;
  numeroConselho: string;
  ufConselho: string;
  unidade: string;
  equipe: string;
  microarea: string;
};

export type GravacaoProfissional = {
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
};

export type PortaProfissionais = {
  listar(): Promise<ProfissionalGravado[]>;
  buscar(id: string): Promise<ProfissionalGravado | null>;
  tipoDoEmail(email: string, excetoUsuarioId?: string): Promise<string | null>;
  conselhoEmUso(
    conselho: string,
    uf: string,
    numero: string,
    excetoId?: string,
  ): Promise<boolean>;
  inserir(novo: NovoProfissional): Promise<void>;
  atualizar(
    id: string,
    gravacao: GravacaoProfissional,
    durante: (anterior: ProfissionalGravado) => Promise<void>,
  ): Promise<ProfissionalGravado>;
  listarCbos(): Promise<{ codigo: string; descricao: string }[]>;
  buscarCbo(codigo: string): Promise<{ codigo: string; descricao: string } | null>;
};
