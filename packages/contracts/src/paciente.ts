import { z } from "zod";
import { clienteIdOpcional } from "./cliente.ts";
import { hojeSaoPaulo, texto } from "./profissional.ts";

const UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO",
  "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR",
  "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO",
] as const;

const TIPOS_SANGUINEOS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

function soDigitos(valor: unknown): string {
  if (typeof valor !== "string") return "";
  return valor.replace(/\D/g, "");
}

export function cpfValidoPaciente(digitosCpf: string): boolean {
  if (!/^\d{11}$/.test(digitosCpf) || /^(\d)\1{10}$/.test(digitosCpf)) return false;
  const nums = digitosCpf.split("").map(Number);
  let soma = 0;
  for (let i = 0; i < 9; i += 1) soma += nums[i] * (10 - i);
  let digito = (soma * 10) % 11;
  if (digito === 10) digito = 0;
  if (digito !== nums[9]) return false;
  soma = 0;
  for (let i = 0; i < 10; i += 1) soma += nums[i] * (11 - i);
  digito = (soma * 10) % 11;
  if (digito === 10) digito = 0;
  return digito === nums[10];
}

function dataCalendario(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [ano, mes, dia] = iso.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia;
}

const textoOpcional = (rotulo: string, maximo: number) =>
  z.preprocess(
    (valor) => {
      if (valor === undefined || valor === null) return null;
      const limpo = String(valor).trim();
      return limpo === "" ? null : limpo;
    },
    z.string().max(maximo, `${rotulo} aceita no máximo ${maximo} caracteres.`).nullable(),
  );

export const corpoPaciente = z.object({
  nome: texto("Nome", 160),
  nascimento: z
    .string({
      required_error: "Preencha Data de nascimento.",
      invalid_type_error: "Preencha Data de nascimento.",
    })
    .trim()
    .min(1, "Preencha Data de nascimento.")
    .refine(dataCalendario, "Data de nascimento inválida.")
    .refine((iso) => iso <= hojeSaoPaulo(), "Data de nascimento não pode estar no futuro."),
  cpf: z.preprocess(
    (valor) => (typeof valor === "string" ? soDigitos(valor) : valor),
    z
      .string({ required_error: "Preencha CPF.", invalid_type_error: "Preencha CPF." })
      .min(1, "Preencha CPF.")
      .refine(cpfValidoPaciente, "CPF inválido."),
  ),
  telefone: z.preprocess(
    (valor) => (typeof valor === "string" ? soDigitos(valor) : valor),
    z
      .string({ required_error: "Preencha Telefone.", invalid_type_error: "Preencha Telefone." })
      .regex(/^\d{10,11}$/, "Telefone deve ter 10 ou 11 dígitos."),
  ),
  email: z
    .string({ required_error: "Preencha E-mail.", invalid_type_error: "Preencha E-mail." })
    .trim()
    .min(1, "Preencha E-mail.")
    .max(160, "E-mail aceita no máximo 160 caracteres.")
    .email("E-mail inválido.")
    .transform((v) => v.toLowerCase()),
  nomeMae: textoOpcional("Nome da mãe", 160),
  sexo: z.preprocess(
    (valor) => (valor === undefined || valor === null || String(valor).trim() === "" ? null : String(valor).trim()),
    z.enum(["feminino", "masculino", "outro"], { invalid_type_error: "Sexo inválido." }).nullable(),
  ),
  tipoSanguineo: z.preprocess(
    (valor) => (valor === undefined || valor === null || String(valor).trim() === "" ? null : String(valor).trim().toUpperCase()),
    z.enum(TIPOS_SANGUINEOS, { invalid_type_error: "Tipo sanguíneo inválido." }).nullable(),
  ),
  cns: z.preprocess(
    (valor) => {
      if (valor === undefined || valor === null || String(valor).trim() === "") return null;
      return soDigitos(valor);
    },
    z
      .string()
      .regex(/^\d{15}$/, "CNS deve ter 15 dígitos.")
      .nullable(),
  ),
  cep: z.preprocess(
    (valor) => {
      if (valor === undefined || valor === null || String(valor).trim() === "") return null;
      return soDigitos(valor);
    },
    z
      .string()
      .regex(/^\d{8}$/, "CEP deve ter 8 dígitos.")
      .nullable(),
  ),
  logradouro: texto("Logradouro", 160),
  numero: texto("Número", 30),
  complemento: textoOpcional("Complemento", 120),
  bairro: texto("Bairro", 120),
  municipio: texto("Município", 120),
  uf: z.preprocess(
    (valor) => (valor === undefined || valor === null || String(valor).trim() === "" ? null : String(valor).trim().toUpperCase()),
    z.enum(UFS, { invalid_type_error: "UF inválida." }).nullable(),
  ),
  unidadeId: z.preprocess(
    (valor) => (valor === undefined || valor === null || String(valor).trim() === "" ? null : String(valor).trim()),
    z.string().uuid("Unidade inválida.").nullable(),
  ),
  criarAcesso: z.preprocess((valor) => {
    if (valor === true || valor === "true" || valor === "1") return true;
    if (valor === false || valor === "false" || valor === "0" || valor === "" || valor === undefined || valor === null) {
      return false;
    }
    return valor;
  }, z.boolean()),
});

export type CorpoPaciente = z.infer<typeof corpoPaciente>;

export const corpoPacienteCriacao = corpoPaciente.extend({
  clienteId: clienteIdOpcional,
});

export type CorpoPacienteCriacao = z.infer<typeof corpoPacienteCriacao>;

export const corpoSituacaoPaciente = z.object({
  situacao: z.enum(["ativo", "inativo"], {
    required_error: "Informe a situação.",
    invalid_type_error: "Situação inválida.",
  }),
  motivo: textoOpcional("Motivo", 240),
});

export type CorpoSituacaoPaciente = z.infer<typeof corpoSituacaoPaciente>;

export const corpoConvenioPaciente = z.object({
  plano: texto("Convênio / Plano", 120),
  numeroCarteira: z
    .string({
      required_error: "Preencha Número da Carteira.",
      invalid_type_error: "Preencha Número da Carteira.",
    })
    .trim()
    .min(3, "Número da Carteira deve ter pelo menos 3 caracteres.")
    .max(60, "Número da Carteira aceita no máximo 60 caracteres."),
  titular: textoOpcional("Nome do Titular", 120),
  validade: z.preprocess(
    (valor) => (valor === undefined || valor === null || String(valor).trim() === "" ? null : String(valor).trim()),
    z
      .string()
      .refine(dataCalendario, "Data de validade inválida.")
      .nullable(),
  ),
  ativo: z.boolean().default(true),
});

export type CorpoConvenioPaciente = z.infer<typeof corpoConvenioPaciente>;

export type ConvenioPaciente = {
  id: string;
  plano: string;
  numeroCarteira: string;
  titular: string | null;
  validade: string | null;
  ativo: boolean;
  atualizadoEm: string;
};

export type Paciente = {
  id: string;
  usuarioId: string | null;
  nome: string;
  nascimento: string;
  cpf: string;
  telefone: string;
  email: string;
  nomeMae: string | null;
  sexo: "feminino" | "masculino" | "outro" | null;
  tipoSanguineo: string | null;
  cns: string | null;
  cep: string | null;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  municipio: string;
  uf: string | null;
  fotoChave: string | null;
  origem: "autocadastro" | "equipe";
  situacao: "ativo" | "inativo";
  unidadeId: string | null;
  unidadeNome: string | null;
  motivoInativacao: string | null;
  convenio: ConvenioPaciente | null;
  criadoEm: string;
};

export type SinalVitalPaciente = {
  id: string;
  pressaoSistolica: number;
  pressaoDiastolica: number;
  frequenciaCardiaca: number;
  temperatura: number;
  spo2: number;
  peso: number;
  altura: number | null;
  frequenciaRespiratoria: number | null;
  medidoEm: string;
};

export type RegistroClinicoPaciente = {
  id: string;
  tipo: "consulta" | "cirurgia" | "exame" | "emergencia";
  condicao: string | null;
  descricao: string;
  profissional: string;
  dataEvento: string;
};

export type MedicamentoPaciente = {
  id: string;
  nome: string;
  dosagem: string;
  frequencia: string;
  inicio: string;
  fim: string | null;
  prescritor: string;
};

export type AlergiaPaciente = {
  id: string;
  alergeno: string;
  reacao: string;
  severidade: "leve" | "moderada" | "grave";
};

export type HistoricoFamiliarPaciente = {
  id: string;
  parentesco: string;
  condicao: string;
  observacoes: string | null;
};

export type ProcedimentoPaciente = {
  id: string;
  nome: string;
  descricao: string;
  dataProcedimento: string;
};

export type ProntuarioPaciente = {
  paciente: Paciente;
  temDadosClinicos: boolean;
  sinaisVitais: SinalVitalPaciente[];
  registrosClinicos: RegistroClinicoPaciente[];
  medicamentos: MedicamentoPaciente[];
  alergias: AlergiaPaciente[];
  historicoFamiliar: HistoricoFamiliarPaciente[];
  procedimentos: ProcedimentoPaciente[];
};
