import { z } from "zod";
import { clienteIdOpcional } from "./cliente.ts";
import { texto } from "./profissional.ts";

export const corpoUsuarioComum = z.object({
  nome: texto("Nome", 120),
  nascimento: z
    .string({
      required_error: "Preencha Data de nascimento.",
      invalid_type_error: "Preencha Data de nascimento.",
    })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (AAAA-MM-DD)"),
  cpf: z
    .string({
      required_error: "Preencha CPF.",
      invalid_type_error: "Preencha CPF.",
    })
    .regex(/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/, "CPF inválido"),
  sexo: z.enum(["M", "F", "O"], {
    errorMap: () => ({ message: "Sexo inválido." }),
  }),
  telefone: z
    .string({
      required_error: "Preencha Telefone.",
      invalid_type_error: "Preencha Telefone.",
    })
    .regex(/^\+?\d{10,11}$/, "Telefone inválido"),
  email: z
    .string({
      required_error: "Preencha E-mail.",
      invalid_type_error: "Preencha E-mail.",
    })
    .email("E-mail inválido.")
    .toLowerCase(),
});

export const corpoUsuarioPaciente = corpoUsuarioComum.extend({
  perfil: z.literal("paciente"),
  logradouro: texto("Logradouro", 120),
  numero: texto("Número", 20),
  complemento: z.string().max(60).optional(),
  bairro: texto("Bairro", 80),
  municipio: texto("Município", 80),
  uf: z
    .string({
      required_error: "Preencha UF.",
      invalid_type_error: "Preencha UF.",
    })
    .length(2, "UF inválida."),
  cep: z.string().regex(/^\d{5}-?\d{3}$/, "CEP inválido"),
  cns: z.string().regex(/^\d{15}$/, "CNS inválido").optional(),
});

export const corpoUsuarioProfissional = corpoUsuarioComum.extend({
  perfil: z.literal("profissional"),
  cbo: z.string().regex(/^\d{6}$/, "CBO inválido"),
  conselho: z.enum(
    ["CRM", "COREN", "CREFITO", "CRO", "CRP", "CRF", "CRMV", "CRN", "CRB", "CRQ", "CAU", "CRA", "CRV"],
    { errorMap: () => ({ message: "Conselho inválido." }) },
  ),
  numeroConselho: z
    .string({
      required_error: "Preencha Número do conselho.",
      invalid_type_error: "Preencha Número do conselho.",
    })
    .min(1, "Preencha Número do conselho."),
  ufConselho: z
    .string({
      required_error: "Preencha UF do conselho.",
      invalid_type_error: "Preencha UF do conselho.",
    })
    .length(2, "UF inválida."),
  unidadeId: z
    .string({
      required_error: "Preencha Unidade.",
      invalid_type_error: "Preencha Unidade.",
    })
    .uuid("Unidade inválida."),
  equipeId: z.string().uuid("Equipe inválida.").optional(),
  microareaId: z.string().uuid("Microárea inválida.").optional(),
  tipoVinculo: z.enum(
    ["autonomo", "clt", "socio", "cooperado", "estatutario", "residente"],
    { errorMap: () => ({ message: "Tipo de vínculo inválido." }) },
  ),
  cns: z.string().regex(/^\d{15}$/, "CNS inválido").optional(),
});

export const corpoUsuarioGestao = corpoUsuarioComum.extend({
  perfil: z.enum(["admin", "gestor"], {
    errorMap: () => ({ message: "Perfil inválido." }),
  }),
});

export const corpoUsuario = z.discriminatedUnion("perfil", [
  corpoUsuarioPaciente,
  corpoUsuarioProfissional,
  corpoUsuarioGestao,
]);

export type CorpoUsuario = z.infer<typeof corpoUsuario>;

export const corpoUsuarioCriacao = z.discriminatedUnion("perfil", [
  corpoUsuarioPaciente.extend({ clienteId: clienteIdOpcional }),
  corpoUsuarioProfissional.extend({ clienteId: clienteIdOpcional }),
  corpoUsuarioGestao.extend({ clienteId: clienteIdOpcional }),
]);

export type CorpoUsuarioCriacao = z.infer<typeof corpoUsuarioCriacao>;

export type UsuarioLista = {
  id: string;
  nome: string;
  email: string;
  perfil: "paciente" | "profissional" | "admin" | "gestor";
  situacao: string;
  motivoInativacao: string | null;
  inativadoEm: string | null;
  inativadoPor: string | null;
};

export type RespostaCriarUsuario = {
  usuario: UsuarioLista;
  senhaTemporaria: string;
};
