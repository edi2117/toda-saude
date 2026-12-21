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
  Query,
  Res,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { ARQUIVOS_PROFISSIONAL, type PortasArquivo } from "./arquivos.ts";
import { FotoErro } from "./foto-erro.ts";
import {
  type ArquivoRecebido,
  guardarFotoProfissional,
  LIMITE_FOTO,
  lerFotoProfissional,
  removerFotoProfissional,
} from "./foto.ts";
import { carregarCorpoProfissional, carregarCorpoProfissionalCriacao, criarProfissional } from "./criar.ts";
import {
  atualizarProfissional,
  emitirSenhaTemporaria,
  listarProfissionais,
  obterProfissional,
} from "./profissionais.service.ts";

@Controller()
export class ProfissionaisController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
    @Inject(ARQUIVOS_PROFISSIONAL) private readonly arquivos: PortasArquivo,
  ) {}

  @Post("profissionais")
  @HttpCode(201)
  criar(@Body() corpo: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoProfissionalCriacao(__dirname);
      return criarProfissional({ autorizacao, corpo }, this.deps(), esquema);
    });
  }

  @Get("profissionais")
  listar(@Query("q") busca?: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarProfissionais(autorizacao, this.deps(), busca));
  }

  @Get("profissionais/:id")
  obter(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => obterProfissional(autorizacao, id, this.deps()));
  }

  @Patch("profissionais/:id")
  atualizar(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoProfissional(__dirname);
      return atualizarProfissional({ autorizacao, id, corpo }, this.deps(), esquema);
    });
  }

  @Post("profissionais/:id/foto")
  @HttpCode(200)
  @UseFilters(FotoErro)
  @UseInterceptors(
    FileInterceptor("foto", {
      limits: { fileSize: LIMITE_FOTO, files: 1, fields: 0, parts: 1 },
    }),
  )
  enviarFoto(
    @Param("id") id: string,
    @UploadedFile() arquivo?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(() =>
      guardarFotoProfissional({ autorizacao, id, arquivo }, this.deps(), this.arquivos),
    );
  }

  @Delete("profissionais/:id/foto")
  @HttpCode(200)
  removerFoto(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => removerFotoProfissional({ autorizacao, id }, this.deps(), this.arquivos));
  }

  @Get("profissionais/:id/foto")
  async foto(
    @Param("id") id: string,
    @Res() resposta: { set(cabecalhos: Record<string, string>): void; send(corpo: Buffer): void },
    @Headers("authorization") autorizacao?: string,
  ) {
    const arquivo = await this.chamar(() =>
      lerFotoProfissional({ autorizacao, id }, this.deps(), this.arquivos),
    );
    resposta.set({
      "Content-Type": arquivo.tipo,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    resposta.send(arquivo.bytes);
  }

  @Post("profissionais/:id/senha-temporaria")
  @HttpCode(200)
  senha(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => emitirSenhaTemporaria({ autorizacao, id }, this.deps()));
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
