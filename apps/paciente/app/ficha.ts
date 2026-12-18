export type FichaPaciente = {
  id: string;
  nome: string;
  nascimento: string;
  cpf: string;
  telefone: string;
  email: string;
  logradouro: string;
  numero: string;
  bairro: string;
  municipio: string;
  cns: string | null;
  tipoSanguineo: string | null;
  fotoUrl: string | null;
  origem: string;
  situacao: string;
  senhaTemporaria?: boolean;
};
