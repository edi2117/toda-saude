const ROTULOS: readonly (readonly [string, string])[] = [
  ["Número do conselho", "numeroConselho"],
  ["Número de conselho", "numeroConselho"],
  ["UF do conselho", "ufConselho"],
  ["Data de nascimento", "nascimento"],
  ["Carga horária", "cargaHoraria"],
  ["Tipo de vínculo", "tipoVinculo"],
  ["E-mail", "email"],
  ["CBO", "cbo"],
  ["Nome", "nome"],
  ["Unidade", "unidade"],
  ["Equipe", "equipe"],
  ["Microárea", "microarea"],
  ["CPF", "cpf"],
  ["CNS", "cns"],
  ["Sexo", "sexo"],
  ["Etnia", "etnia"],
  ["Cor", "cor"],
  ["Naturalidade", "naturalidade"],
  ["Nacionalidade", "nacionalidade"],
  ["Escolaridade", "escolaridade"],
  ["Telefone", "telefone"],
  ["CEP", "cep"],
  ["Logradouro", "logradouro"],
  ["Complemento", "complemento"],
  ["Número", "numero"],
  ["Bairro", "bairro"],
  ["Município", "municipio"],
  ["UF", "uf"],
  ["CNES", "cnes"],
  ["CNPJ", "cnpj"],
];

export function campoDaMensagem(mensagem: string): string | null {
  const achado = ROTULOS.find(([rotulo]) => mensagem.includes(rotulo));
  return achado ? achado[1] : null;
}

export function irAoCampo(mensagem: string) {
  const id = campoDaMensagem(mensagem);
  if (!id) return;
  const campo = document.getElementById(id);
  if (!campo) return;
  campo.closest("label")?.scrollIntoView({ behavior: "smooth", block: "center" });
  campo.focus({ preventScroll: true });
}
