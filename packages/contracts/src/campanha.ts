import { z } from "zod";
import { texto } from "./profissional.ts";

const DIA = /^\d{4}-\d{2}-\d{2}$/;

function diaReal(valor: string) {
  const data = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

function normalizarQuebras(valor: unknown) {
  return typeof valor === "string" ? valor.replace(/\r\n?/g, "\n") : valor;
}

function dia(rotulo: string) {
  return z
    .string({ required_error: `Preencha ${rotulo}.`, invalid_type_error: `Preencha ${rotulo}.` })
    .min(1, `Preencha ${rotulo}.`)
    .regex(DIA, `${rotulo} inválido.`)
    .refine(diaReal, `${rotulo} inválido.`);
}

export const corpoCampanha = z
  .object({
    titulo: texto("Título", 120),
    subtitulo: texto("Subtítulo", 160),
    descricao: z.preprocess(normalizarQuebras, texto("Descrição", 4000)),
    inicio: dia("Início"),
    fim: dia("Fim"),
    exibirNaWeb: z.enum(["true", "false"], {
      errorMap: () => ({ message: "Informe se a campanha aparece na web." }),
    }),
  })
  .superRefine((valor, ctx) => {
    if (!DIA.test(valor.fim) || !diaReal(valor.fim)) return;
    if (valor.fim <= valor.inicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fim"],
        message: "A data de fim tem que ser depois da data de início.",
      });
    }
  });

export type CorpoCampanha = z.infer<typeof corpoCampanha>;
