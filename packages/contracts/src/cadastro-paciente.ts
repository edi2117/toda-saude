import { z } from "zod";
import { corpoProfissional } from "./profissional.ts";

export const corpoProfissionalNovo = corpoProfissional.superRefine((corpo, ctx) => {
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
  if (corpo.unidade.trim() === "") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["unidade"],
      message: "Preencha Unidade.",
    });
  }
  if (corpo.equipe.trim() === "") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["equipe"],
      message: "Preencha Equipe.",
    });
  }
  if (corpo.microarea.trim() === "") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["microarea"],
      message: "Preencha Microárea.",
    });
  }
  if (corpo.tipoVinculo === "") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["tipoVinculo"],
      message: "Preencha Tipo de vínculo.",
    });
  }
});

export type CorpoProfissionalNovo = z.infer<typeof corpoProfissionalNovo>;
