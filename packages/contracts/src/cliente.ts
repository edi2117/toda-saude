import { z } from "zod";

function texto(rotulo: string, maximo: number) {
  return z
    .string({
      required_error: `Preencha ${rotulo}.`,
      invalid_type_error: `Preencha ${rotulo}.`,
    })
    .trim()
    .min(1, `Preencha ${rotulo}.`)
    .max(maximo, `${rotulo} aceita no máximo ${maximo} caracteres.`);
}

export const clienteIdOpcional = z.preprocess(
  (valor) => (valor === undefined || valor === null || valor === "" ? undefined : valor),
  z.string().uuid("Cliente inválido.").optional(),
);

export const corpoCliente = z.object({
  nome: texto("Nome", 120),
  tipo: z.enum(["municipio", "condominio", "empresa", "associacao"], {
    errorMap: () => ({ message: "Tipo inválido." }),
  }),
  endereco: texto("Endereço", 200),
  telefone: texto("Telefone", 30),
  email: z
    .string({
      required_error: "Preencha E-mail.",
      invalid_type_error: "Preencha E-mail.",
    })
    .trim()
    .min(1, "Preencha E-mail.")
    .max(120, "E-mail aceita no máximo 120 caracteres.")
    .email("E-mail inválido."),
});

export type CorpoCliente = z.infer<typeof corpoCliente>;
