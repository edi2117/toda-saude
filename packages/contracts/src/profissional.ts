import { z } from "zod";

const UFS = [
  "AC",
  "AL",
  "AM",
  "AP",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MG",
  "MS",
  "MT",
  "PA",
  "PB",
  "PE",
  "PI",
  "PR",
  "RJ",
  "RN",
  "RO",
  "RR",
  "RS",
  "SC",
  "SE",
  "SP",
  "TO",
] as const;

export function texto(rotulo: string, maximo: number) {
  return z
    .string({
      required_error: `Preencha ${rotulo}.`,
      invalid_type_error: `Preencha ${rotulo}.`,
    })
    .trim()
    .min(1, `Preencha ${rotulo}.`)
    .max(maximo, `${rotulo} aceita no máximo ${maximo} caracteres.`);
}

function soDigitos(valor: unknown): unknown {
  if (typeof valor !== "string") return valor;
  return valor.replace(/\D/g, "");
}

function digitos(mensagem: string, regra: RegExp) {
  return z.preprocess(
    soDigitos,
    z
      .string({ required_error: mensagem, invalid_type_error: mensagem })
      .regex(regra, mensagem),
  );
}

function cpfValido(digitosCpf: string): boolean {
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

export function hojeSaoPaulo(agora = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(agora);
  const ano = partes.find((parte) => parte.type === "year")?.value ?? "";
  const mes = partes.find((parte) => parte.type === "month")?.value ?? "";
  const dia = partes.find((parte) => parte.type === "day")?.value ?? "";
  return `${ano}-${mes}-${dia}`;
}

function dataCalendario(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [ano, mes, dia] = iso.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia;
}

const opcionalDigitos = (mensagem: string) =>
  z.preprocess(
    (valor) => (valor === undefined || valor === null ? "" : soDigitos(valor)),
    z.string({ invalid_type_error: mensagem }),
  );

const vazio = (maximo: number) =>
  z.preprocess(
    (valor) => (valor === undefined || valor === null ? "" : valor),
    z.string().trim().max(maximo),
  );

export const corpoProfissional = z
  .object({
    nome: texto("Nome", 200),
    email: z
      .string({
        required_error: "Preencha E-mail.",
        invalid_type_error: "Preencha E-mail.",
      })
      .trim()
      .min(1, "Preencha E-mail.")
      .max(200, "E-mail aceita no máximo 200 caracteres.")
      .email("E-mail inválido."),
    cbo: z
      .string({
        required_error: "Preencha CBO.",
        invalid_type_error: "Preencha CBO.",
      })
      .regex(/^\d{6}$/, "CBO fora do catálogo."),
    numeroConselho: texto("Número do conselho", 20),
    ufConselho: z.enum(UFS, {
      errorMap: (issue) =>
        issue.code === "invalid_type"
          ? { message: "Preencha UF do conselho." }
          : { message: "UF do conselho inválida." },
    }),
    unidade: texto("Unidade", 120),
    equipe: texto("Equipe", 120),
    microarea: texto("Microárea", 120),
    cpf: z.preprocess(soDigitos, z.string({ required_error: "CPF inválido.", invalid_type_error: "CPF inválido." })).refine(cpfValido, "CPF inválido."),
    cns: digitos("CNS inválido.", /^\d{15}$/),
    nascimento: z
      .string({
        required_error: "Preencha Data de nascimento.",
        invalid_type_error: "Preencha Data de nascimento.",
      })
      .superRefine((valor, ctx) => {
        if (!dataCalendario(valor) || valor > hojeSaoPaulo()) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Data de nascimento inválida." });
        }
      }),
    sexo: z.enum(["feminino", "masculino"], { errorMap: () => ({ message: "Sexo inválido." }) }),
    cor: z.enum(["branca", "preta", "parda", "amarela", "indigena"], {
      errorMap: () => ({ message: "Cor inválida." }),
    }),
    etnia: vazio(80),
    naturalidade: texto("Naturalidade", 120),
    nacionalidade: texto("Nacionalidade", 80),
    escolaridade: z.enum(
      [
        "fundamental_incompleto",
        "fundamental_completo",
        "medio_incompleto",
        "medio_completo",
        "superior_incompleto",
        "superior_completo",
        "especializacao",
        "mestrado",
        "doutorado",
      ],
      { errorMap: () => ({ message: "Escolaridade inválida." }) },
    ),
    telefone: digitos("Telefone inválido.", /^\d{10,11}$/),
    cep: digitos("CEP inválido.", /^\d{8}$/),
    logradouro: texto("Logradouro", 200),
    numero: texto("Número", 20),
    complemento: vazio(120),
    bairro: texto("Bairro", 120),
    municipio: texto("Município", 120),
    uf: z.enum(UFS, { errorMap: () => ({ message: "UF inválida." }) }),
    cnes: opcionalDigitos("CNES inválido."),
    cnpj: opcionalDigitos("CNPJ inválido."),
    tipoVinculo: z.enum(["autonomo", "clt", "socio", "cooperado", "estatutario", "residente"], {
      errorMap: () => ({ message: "Tipo de vínculo inválido." }),
    }),
    cargaHoraria: z
      .number({
        invalid_type_error: "Carga horária inválida.",
        required_error: "Carga horária inválida.",
      })
      .int("Carga horária inválida.")
      .min(0, "Carga horária inválida.")
      .max(66, "Carga horária acima de 66 horas."),
  })
  .superRefine((corpo, ctx) => {
    if (corpo.cor === "indigena") {
      if (corpo.etnia.trim() === "") {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["etnia"], message: "Preencha Etnia." });
      }
    } else if (corpo.etnia.trim() !== "") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["etnia"], message: "Etnia só vale para cor indígena." });
    }
    if (corpo.cnes === "" && corpo.cnpj === "") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["cnes"], message: "Preencha CNES ou CNPJ." });
    } else {
      if (corpo.cnes !== "" && !/^\d{7}$/.test(corpo.cnes)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["cnes"], message: "CNES inválido." });
      }
      if (corpo.cnpj !== "" && !/^\d{14}$/.test(corpo.cnpj)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["cnpj"], message: "CNPJ inválido." });
      }
    }
  })
  .transform((corpo) => ({
    ...corpo,
    etnia: corpo.cor === "indigena" ? corpo.etnia.trim() : "",
  }));

export type CorpoProfissional = z.infer<typeof corpoProfissional>;
