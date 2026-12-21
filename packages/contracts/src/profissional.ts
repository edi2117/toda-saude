import { z } from "zod";
import { clienteIdOpcional } from "./cliente.ts";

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

const CBO_CLINICO_EXATO = new Set([
  "223505",
  "322205",
  "322230",
  "223605",
  "223905",
  "223810",
  "251510",
  "223710",
]);

const CBO_CLINICO_PREFIXO = ["2251", "2252", "2253", "2232"];

function cboClinico(codigo: string): boolean {
  return CBO_CLINICO_EXATO.has(codigo) || CBO_CLINICO_PREFIXO.some((prefixo) => codigo.startsWith(prefixo));
}

function escolhaOpcional(valores: readonly string[], mensagem: string) {
  return z.preprocess(
    (valor) => (valor === undefined || valor === null ? "" : valor),
    z.string().superRefine((valor, ctx) => {
      if (valor !== "" && !valores.includes(valor)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: mensagem });
      }
    }),
  );
}

const objetoProfissional = z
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
    numeroConselho: vazio(20),
    ufConselho: escolhaOpcional(UFS, "UF do conselho inválida."),
    unidade: vazio(120),
    equipe: vazio(120),
    microarea: vazio(120),
    cpf: z.preprocess(soDigitos, z.string({ required_error: "CPF inválido.", invalid_type_error: "CPF inválido." })).refine(cpfValido, "CPF inválido."),
    cns: opcionalDigitos("CNS inválido.").refine(
      (valor) => valor === "" || /^\d{15}$/.test(valor),
      "CNS inválido.",
    ),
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
    cor: escolhaOpcional(
      ["branca", "preta", "parda", "amarela", "indigena"] as const,
      "Cor inválida.",
    ),
    etnia: vazio(80),
    naturalidade: vazio(120),
    nacionalidade: vazio(80),
    escolaridade: escolhaOpcional(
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
      ] as const,
      "Escolaridade inválida.",
    ),
    telefone: digitos("Telefone inválido.", /^\d{10,11}$/),
    cep: opcionalDigitos("CEP inválido.").refine(
      (valor) => valor === "" || /^\d{8}$/.test(valor),
      "CEP inválido.",
    ),
    logradouro: vazio(200),
    numero: vazio(20),
    complemento: vazio(120),
    bairro: vazio(120),
    municipio: vazio(120),
    uf: escolhaOpcional(UFS, "UF inválida."),
    cnes: opcionalDigitos("CNES inválido."),
    cnpj: opcionalDigitos("CNPJ inválido."),
    tipoVinculo: escolhaOpcional(
      ["autonomo", "clt", "socio", "cooperado", "estatutario", "residente"] as const,
      "Tipo de vínculo inválido.",
    ),
    cargaHoraria: z.preprocess(
      (valor) => (valor === "" || valor === undefined || valor === null ? null : valor),
      z
        .number({
          invalid_type_error: "Carga horária inválida.",
          required_error: "Carga horária inválida.",
        })
        .int("Carga horária inválida.")
        .min(0, "Carga horária inválida.")
        .max(66, "Carga horária acima de 66 horas.")
        .nullable(),
    ),
  });

function refinarProfissional(
  corpo: z.infer<typeof objetoProfissional>,
  ctx: z.RefinementCtx,
) {
  if (corpo.cor !== "indigena" && corpo.etnia.trim() !== "") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["etnia"], message: "Etnia só vale para cor indígena." });
  }
  if (cboClinico(corpo.cbo)) {
    if (corpo.numeroConselho.trim() === "") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["numeroConselho"],
        message: "Preencha Número do conselho.",
      });
    }
    if (corpo.ufConselho === "") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ufConselho"],
        message: "Preencha UF do conselho.",
      });
    }
  }
  if (corpo.cnes !== "" && !/^\d{7}$/.test(corpo.cnes)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["cnes"], message: "CNES inválido." });
  }
  if (corpo.cnpj !== "" && !/^\d{14}$/.test(corpo.cnpj)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["cnpj"], message: "CNPJ inválido." });
  }
  if (corpo.tipoVinculo === "autonomo" && corpo.cnpj === "") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["cnpj"], message: "Preencha CNPJ." });
  }
}

function transformarProfissional<T extends z.infer<typeof objetoProfissional>>(corpo: T) {
  return {
    ...corpo,
    etnia: corpo.cor === "indigena" ? corpo.etnia.trim() : "",
  };
}

export const corpoProfissional = objetoProfissional
  .superRefine(refinarProfissional)
  .transform(transformarProfissional);

export type CorpoProfissional = z.infer<typeof corpoProfissional>;

export const corpoProfissionalCriacao = objetoProfissional
  .extend({ clienteId: clienteIdOpcional })
  .superRefine(refinarProfissional)
  .transform(transformarProfissional);

export type CorpoProfissionalCriacao = z.infer<typeof corpoProfissionalCriacao>;
