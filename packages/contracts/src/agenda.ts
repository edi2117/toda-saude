import { z } from "zod";
import { cpfValido, dataCalendario, hojeSaoPaulo, soDigitos, texto } from "./profissional.ts";

const FIM_ANTES_DO_INICIO = "O fim tem que ser depois do início.";
const LIMITE_DO_BLOQUEIO = 366 * 24 * 60 * 60 * 1000;

function erros(mensagem: string) {
  return { required_error: mensagem, invalid_type_error: mensagem };
}

function recusar(ctx: z.RefinementCtx, message: string, path: (string | number)[]) {
  ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
}

function momento(mensagem: string) {
  return z
    .string(erros(mensagem))
    .refine(
      (valor) =>
        /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):(00|30)$/.test(valor) &&
        dataCalendario(valor.slice(0, 10)),
      mensagem,
    );
}

function hora(mensagem: string) {
  return z.string(erros(mensagem)).regex(/^([01]\d|2[0-3]):(00|30)$/, mensagem);
}

export const corpoPacienteRapido = z.object(
  {
    nome: texto("Nome", 200),
    cpf: z
      .preprocess(soDigitos, z.string(erros("CPF inválido.")))
      .refine(cpfValido, "CPF inválido."),
    nascimento: z
      .string(erros("Preencha Data de nascimento."))
      .refine(
        (valor) => dataCalendario(valor) && valor <= hojeSaoPaulo(),
        "Data de nascimento inválida.",
      ),
    telefone: z.preprocess(
      soDigitos,
      z.string(erros("Telefone inválido.")).regex(/^\d{10,11}$/, "Telefone inválido."),
    ),
  },
  erros("Preencha Nome."),
);

const EXPEDIENTE_INVALIDO = "Expediente inválido.";

export const corpoExpediente = z
  .object(
    {
      intervalos: z
        .array(
          z.object(
            {
              diaSemana: z
                .number(erros(EXPEDIENTE_INVALIDO))
                .int(EXPEDIENTE_INVALIDO)
                .min(0, EXPEDIENTE_INVALIDO)
                .max(6, EXPEDIENTE_INVALIDO),
              inicio: hora(EXPEDIENTE_INVALIDO),
              fim: hora(EXPEDIENTE_INVALIDO),
            },
            erros(EXPEDIENTE_INVALIDO),
          ),
          erros(EXPEDIENTE_INVALIDO),
        )
        .max(42, EXPEDIENTE_INVALIDO),
    },
    erros(EXPEDIENTE_INVALIDO),
  )
  .superRefine(({ intervalos }, ctx) => {
    if (intervalos.some((intervalo) => intervalo.fim <= intervalo.inicio)) {
      recusar(ctx, FIM_ANTES_DO_INICIO, ["intervalos"]);
      return;
    }
    const sobrepostos = intervalos.some((um, posicao) =>
      intervalos
        .slice(posicao + 1)
        .some(
          (outro) =>
            um.diaSemana === outro.diaSemana && um.inicio < outro.fim && outro.inicio < um.fim,
        ),
    );
    if (sobrepostos) recusar(ctx, "Há intervalos sobrepostos no mesmo dia.", ["intervalos"]);
  });

const BLOQUEIO_INVALIDO = "Bloqueio inválido.";

export const corpoBloqueio = z
  .object(
    {
      inicio: momento(BLOQUEIO_INVALIDO),
      fim: momento(BLOQUEIO_INVALIDO),
      motivo: z
        .string(erros(BLOQUEIO_INVALIDO))
        .trim()
        .max(200, "Motivo aceita no máximo 200 caracteres.")
        .nullish()
        .transform((valor) => valor || null),
    },
    erros(BLOQUEIO_INVALIDO),
  )
  .superRefine((corpo, ctx) => {
    if (corpo.fim <= corpo.inicio) {
      recusar(ctx, FIM_ANTES_DO_INICIO, ["fim"]);
      return;
    }
    if (Date.parse(`${corpo.fim}Z`) - Date.parse(`${corpo.inicio}Z`) > LIMITE_DO_BLOQUEIO) {
      recusar(ctx, "O bloqueio aceita no máximo 366 dias.", ["fim"]);
    }
  });

const AGENDAMENTO_INVALIDO = "Agendamento inválido.";

export const corpoAgendamento = z.object(
  {
    profissionalId: z.string(erros(AGENDAMENTO_INVALIDO)).uuid(AGENDAMENTO_INVALIDO),
    pacienteId: z.string(erros(AGENDAMENTO_INVALIDO)).uuid(AGENDAMENTO_INVALIDO),
    inicio: momento(AGENDAMENTO_INVALIDO),
  },
  erros(AGENDAMENTO_INVALIDO),
);

const SEM_MOTIVO = "Informe o motivo do cancelamento.";

export const corpoCancelamento = z.object(
  {
    motivo: z
      .string(erros(SEM_MOTIVO))
      .trim()
      // conta caracteres como o char_length do banco, e não unidades UTF-16
      .refine((valor) => [...valor].length >= 3, SEM_MOTIVO)
      .refine((valor) => [...valor].length <= 500, "Motivo aceita no máximo 500 caracteres."),
  },
  erros(SEM_MOTIVO),
);

const HORARIO_INVALIDO = "Escolha um horário válido.";

export const corpoReagendamento = z.object(
  { inicio: momento(HORARIO_INVALIDO) },
  erros(HORARIO_INVALIDO),
);

export type CorpoPacienteRapido = z.infer<typeof corpoPacienteRapido>;
export type CorpoExpediente = z.infer<typeof corpoExpediente>;
export type CorpoBloqueio = z.infer<typeof corpoBloqueio>;
export type CorpoAgendamento = z.infer<typeof corpoAgendamento>;
export type CorpoCancelamento = z.infer<typeof corpoCancelamento>;
export type CorpoReagendamento = z.infer<typeof corpoReagendamento>;
