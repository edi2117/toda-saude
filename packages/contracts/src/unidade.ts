import { z } from "zod";
import { clienteIdOpcional } from "./cliente.ts";
import { texto } from "./profissional.ts";

export const corpoUnidade = z.object({
  nome: texto("Nome", 120),
  endereco: texto("Endereço", 200),
  telefone: texto("Telefone", 30),
  email: z
    .string({
      required_error: "Preencha E-mail.",
      invalid_type_error: "Preencha E-mail.",
    })
    .email("E-mail inválido.")
    .min(1, "Preencha E-mail.")
    .max(120, "E-mail aceita no máximo 120 caracteres."),
  horarioDeFuncionamento: texto("Horário de funcionamento", 120),
  responsavel: z
    .string()
    .trim()
    .max(120, "Responsável aceita no máximo 120 caracteres.")
    .nullish()
    .default(null),
  removerFoto: z.literal("true").nullish().default(null),
});

export type CorpoUnidade = z.infer<typeof corpoUnidade>;

export const corpoUnidadeCriacao = corpoUnidade.extend({
  clienteId: clienteIdOpcional,
});

export type CorpoUnidadeCriacao = z.infer<typeof corpoUnidadeCriacao>;

export type Unidade = {
  id: string;
  nome: string;
  endereco: string;
  telefone: string;
  email: string;
  horarioDeFuncionamento: string;
  responsavel: string | null;
  fotoChave: string | null;
  criadoEm: string;
};
