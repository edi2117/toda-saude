import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpException,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { type AtorGestao, registrarConflitoDoGestor } from "../auth/guard.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { ARQUIVOS_PACIENTE, type PortasArquivo } from "./paciente.arquivos.ts";
import { PacienteFotoErro } from "./paciente.foto-erro.ts";
import {
  type ArquivoRecebido,
  guardarFotoPaciente,
  lerFotoPaciente,
  LIMITE_FOTO_PACIENTE,
  removerFotoPaciente,
} from "./paciente.foto.ts";
import { PacienteGuard } from "./paciente.guard.ts";
import { obterProntuarioGestao, semearProntuarioGestao } from "./paciente.prontuario.ts";
import {
  alterarSituacaoPaciente,
  atualizarPaciente,
  carregarEsquemasPaciente,
  criarPaciente,
  emitirSenhaTemporariaPaciente,
  listarPacientes,
  obterPaciente,
  salvarConvenioPaciente,
} from "./paciente.service.ts";

type PedidoPaciente = {
  atorGestao?: AtorGestao;
  method?: string;
  path?: string;
  url?: string;
};

@Controller()
export class PacienteController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
    @Inject(ARQUIVOS_PACIENTE) private readonly arquivos: PortasArquivo,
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
  criar(
    @Req() pedido: PedidoPaciente,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquemas = await carregarEsquemasPaciente(__dirname);
      return criarPaciente(
        { autorizacao, ator: pedido.atorGestao, corpo },
        this.deps(),
        esquemas,
      );
    }, pedido);
  }

  @Get("pacientes/:id")
  obter(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => obterPaciente(autorizacao, id, this.deps()));
  }

  @Patch("pacientes/:id")
  @UseGuards(PacienteGuard)
  atualizar(
    @Req() pedido: PedidoPaciente,
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquemas = await carregarEsquemasPaciente(__dirname);
      return atualizarPaciente(
        { autorizacao, ator: pedido.atorGestao, id, corpo },
        this.deps(),
        esquemas,
      );
    }, pedido);
  }

  @Patch("pacientes/:id/situacao")
  @UseGuards(PacienteGuard)
  alterarSituacao(
    @Req() pedido: PedidoPaciente,
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquemas = await carregarEsquemasPaciente(__dirname);
      return alterarSituacaoPaciente(
        { autorizacao, ator: pedido.atorGestao, id, corpo },
        this.deps(),
        esquemas,
      );
    }, pedido);
  }

  @Post("pacientes/:id/senha-temporaria")
  @HttpCode(200)
  @UseGuards(PacienteGuard)
  senha(
    @Req() pedido: PedidoPaciente,
    @Param("id") id: string,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(
      () =>
        emitirSenhaTemporariaPaciente(
          { autorizacao, ator: pedido.atorGestao, id },
          this.deps(),
        ),
      pedido,
    );
  }

  @Put("pacientes/:id/convenio")
  @UseGuards(PacienteGuard)
  salvarConvenio(
    @Req() pedido: PedidoPaciente,
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquemas = await carregarEsquemasPaciente(__dirname);
      return salvarConvenioPaciente(
        { autorizacao, ator: pedido.atorGestao, id, corpo },
        this.deps(),
        esquemas,
      );
    }, pedido);
  }

  @Post("pacientes/:id/foto")
  @HttpCode(200)
  @UseFilters(PacienteFotoErro)
  @UseInterceptors(
    FileInterceptor("foto", {
      limits: { fileSize: LIMITE_FOTO_PACIENTE, files: 1, fields: 0, parts: 1 },
    }),
  )
  enviarFoto(
    @Param("id") id: string,
    @UploadedFile() arquivo?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(() =>
      guardarFotoPaciente({ autorizacao, id, arquivo }, this.deps(), this.arquivos),
    );
  }

  @Delete("pacientes/:id/foto")
  @HttpCode(200)
  removerFoto(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => removerFotoPaciente({ autorizacao, id }, this.deps(), this.arquivos));
  }

  @Get("pacientes/:id/foto")
  async foto(
    @Param("id") id: string,
    @Res()
    resposta: { set(cabecalhos: Record<string, string>): void; send(corpo: Buffer): void },
    @Headers("authorization") autorizacao?: string,
  ) {
    const arquivo = await this.chamar(() =>
      lerFotoPaciente({ autorizacao, id }, this.deps(), this.arquivos),
    );
    resposta.set({
      "Content-Type": arquivo.tipo,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    resposta.send(arquivo.bytes);
  }

  @Get("pacientes/:id/prontuario")
  prontuarioGestao(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => obterProntuarioGestao(autorizacao, id, this.deps()));
  }

  @Post("pacientes/:id/prontuario/demo")
  @HttpCode(200)
  @UseGuards(PacienteGuard)
  semearDemoGestao(
    @Req() pedido: PedidoPaciente,
    @Param("id") id: string,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(
      () => semearProntuarioGestao(autorizacao, id, this.deps(), pedido.atorGestao),
      pedido,
    );
  }

  private deps() {
    return { pool: this.pool, portas: this.portas };
  }

  private async chamar<T>(acao: () => Promise<T>, pedido?: PedidoPaciente): Promise<T> {
    try {
      return await acao();
    } catch (erro) {
      if (erro instanceof ErroHttp) {
        const mensagem =
          erro.status === 409
            ? registrarConflitoDoGestor(pedido?.atorGestao, erro.message, pedido)
            : erro.message;
        throw new HttpException({ mensagem }, erro.status);
      }
      throw erro;
    }
  }
}
