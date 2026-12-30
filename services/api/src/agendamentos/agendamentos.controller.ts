import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpException,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import {
  agendarPacienteNoSlot,
  atribuirMedicoPeriodo,
  listarMedicosAgendamento,
  listarSlotsAgendamento,
  removerMedicoDoSlot,
  salvarLoteAgendamento,
} from "./agendamentos.service.ts";

@Controller("agendamentos")
export class AgendamentosController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Get("medicos")
  medicos(
    @Query("q") q?: unknown,
    @Query("unidadeId") unidadeId?: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(() =>
      listarMedicosAgendamento(autorizacao, this.deps(), { q, unidadeId }),
    );
  }

  @Get("slots")
  slots(
    @Query("unidadeId") unidadeId?: unknown,
    @Query("especialidade") especialidade?: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(() =>
      listarSlotsAgendamento(autorizacao, this.deps(), { unidadeId, especialidade }),
    );
  }

  @Post("lote")
  salvarLote(@Body() corpo: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => salvarLoteAgendamento(autorizacao, this.deps(), corpo));
  }

  @Post("atribuir-medico")
  atribuirMedico(@Body() corpo: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => atribuirMedicoPeriodo(autorizacao, this.deps(), corpo));
  }

  @Delete("slots/:id/medico")
  removerMedico(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => removerMedicoDoSlot(autorizacao, this.deps(), id));
  }

  @Patch("slots/:id/paciente")
  agendarPaciente(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(() => agendarPacienteNoSlot(autorizacao, this.deps(), id, corpo));
  }

  private deps() {
    return { pool: this.pool, portas: this.portas };
  }

  private async chamar<T>(acao: () => Promise<T>): Promise<T> {
    try {
      return await acao();
    } catch (erro) {
      if (erro instanceof ErroHttp) {
        throw new HttpException({ mensagem: erro.message }, erro.status);
      }
      throw erro;
    }
  }
}
