import { z } from "zod";

export const corpoSessao = z.object({
  email: z.string(),
  senha: z.string(),
});
