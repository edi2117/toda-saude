import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpException,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { PacienteGuard } from "./paciente.guard.ts";
import {
  alterarSituacaoPaciente,
  atualizarPaciente,
  carregarEsquemasPaciente,
  criarPaciente,
  emitirSenhaTemporariaPaciente,
  listarPacientes,
  obterPaciente,
} from "./paciente.service.ts";

@Controller()
export class PacienteController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Get("pacientes")
  listar(
    @Query("q") busca?: unknown,
    @Query("situacao") situacao?: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(() => listarPacientes(autorizacao, this.deps(), busca, situacao));
  }

  @Post("pacientes")
  @HttpCode(201)
  @UseGuards(PacienteGuard)
  criar(@Body() corpo: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(async () => {
      const esquemas = await carregarEsquemasPaciente(__dirname);
      return criarPaciente({ autorizacao, corpo }, this.deps(), esquemas);
    });
  }

  @Get("pacientes/:id")
  obter(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => obterPaciente(autorizacao, id, this.deps()));
  }

  @Patch("pacientes/:id")
  @UseGuards(PacienteGuard)
  atualizar(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquemas = await carregarEsquemasPaciente(__dirname);
      return atualizarPaciente({ autorizacao, id, corpo }, this.deps(), esquemas);
    });
  }

  @Patch("pacientes/:id/situacao")
  @UseGuards(PacienteGuard)
  alterarSituacao(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquemas = await carregarEsquemasPaciente(__dirname);
      return alterarSituacaoPaciente({ autorizacao, id, corpo }, this.deps(), esquemas);
    });
  }

  @Post("pacientes/:id/senha-temporaria")
  @HttpCode(200)
  @UseGuards(PacienteGuard)
  senha(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => emitirSenhaTemporariaPaciente({ autorizacao, id }, this.deps()));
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
