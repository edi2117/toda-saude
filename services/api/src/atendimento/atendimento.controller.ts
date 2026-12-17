import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpException,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import {
  criarBloqueio,
  listarProfissionaisDaUnidade,
  obterAgenda,
  obterExpediente,
  removerBloqueio,
  salvarExpediente,
} from "./agenda.ts";
import { cancelarConsulta, marcarConsulta, reagendarConsulta } from "./agendamentos.ts";
import { carregarEsquemasAgenda } from "./esquemas.ts";
import {
  buscarPacientes,
  cadastrarPacienteRapido,
  listarConsultasDoPaciente,
} from "./pacientes.ts";

@Controller("atendimento")
export class AtendimentoController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Get("profissionais")
  @Header("Cache-Control", "no-store")
  profissionais(@Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarProfissionaisDaUnidade(autorizacao, this.deps()));
  }

  @Post("pacientes/busca")
  @HttpCode(200)
  buscar(@Body() corpo: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => buscarPacientes(autorizacao, corpo, this.deps()));
  }

  @Post("pacientes")
  @HttpCode(201)
  cadastrar(@Body() corpo: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(async () => {
      const { corpoPacienteRapido } = await carregarEsquemasAgenda(__dirname);
      return cadastrarPacienteRapido({ autorizacao, corpo }, this.deps(), corpoPacienteRapido);
    });
  }

  @Get("pacientes/:id/agendamentos")
  @Header("Cache-Control", "no-store")
  consultasDoPaciente(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarConsultasDoPaciente(autorizacao, id, this.deps()));
  }

  @Get("profissionais/:id/agenda")
  @Header("Cache-Control", "no-store")
  agenda(
    @Param("id") id: string,
    @Query("de") de: unknown,
    @Query("ate") ate: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(() => obterAgenda({ autorizacao, id, de, ate }, this.deps()));
  }

  @Get("profissionais/:id/expediente")
  @Header("Cache-Control", "no-store")
  expediente(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => obterExpediente(autorizacao, id, this.deps()));
  }

  @Put("profissionais/:id/expediente")
  gravarExpediente(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const { corpoExpediente } = await carregarEsquemasAgenda(__dirname);
      return salvarExpediente({ autorizacao, id, corpo }, this.deps(), corpoExpediente);
    });
  }

  @Post("profissionais/:id/bloqueios")
  @HttpCode(201)
  bloquear(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const { corpoBloqueio } = await carregarEsquemasAgenda(__dirname);
      return criarBloqueio({ autorizacao, id, corpo }, this.deps(), corpoBloqueio);
    });
  }

  @Delete("bloqueios/:id")
  desbloquear(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => removerBloqueio(autorizacao, id, this.deps()));
  }

  @Post("agendamentos")
  @HttpCode(201)
  marcar(@Body() corpo: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(async () => {
      const { corpoAgendamento } = await carregarEsquemasAgenda(__dirname);
      return marcarConsulta({ autorizacao, corpo }, this.deps(), corpoAgendamento);
    });
  }

  @Post("agendamentos/:id/cancelar")
  @HttpCode(200)
  cancelar(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const { corpoCancelamento } = await carregarEsquemasAgenda(__dirname);
      return cancelarConsulta({ autorizacao, id, corpo }, this.deps(), corpoCancelamento);
    });
  }

  @Post("agendamentos/:id/reagendar")
  @HttpCode(201)
  reagendar(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const { corpoReagendamento } = await carregarEsquemasAgenda(__dirname);
      return reagendarConsulta({ autorizacao, id, corpo }, this.deps(), corpoReagendamento);
    });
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
