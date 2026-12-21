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
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { ARQUIVOS_UNIDADE, type PortasArquivo } from "./unidade.arquivos.ts";
import { UnidadeGuard } from "./unidade.guard.ts";
import {
  type ArquivoRecebido,
  carregarCorpoUnidade,
  carregarCorpoUnidadeCriacao,
  criarUnidade,
  listarUnidades,
  obterUnidade,
  atualizarUnidade,
} from "./unidade.service.ts";

@Controller()
export class UnidadeController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
    @Inject(ARQUIVOS_UNIDADE) private readonly arquivos: PortasArquivo,
  ) {}

  @Get("unidades")
  listar(@Query("q") busca?: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarUnidades(autorizacao, this.deps(), busca));
  }

  @Post("unidades")
  @HttpCode(201)
  @UseGuards(UnidadeGuard)
  @UseInterceptors(
    FileInterceptor("imagem", {
      limits: { fileSize: 5_000_000, files: 1, fields: 7, fieldSize: 40_000, parts: 8 },
    }),
  )
  criar(
    @Body() corpo: unknown,
    @UploadedFile() imagem?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoUnidadeCriacao(__dirname);
      return criarUnidade({ autorizacao, corpo, imagem }, this.deps(), esquema);
    });
  }

  @Get("unidades/:id")
  obter(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => obterUnidade(autorizacao, id, this.deps()));
  }

  @Patch("unidades/:id")
  @UseGuards(UnidadeGuard)
  @UseInterceptors(
    FileInterceptor("imagem", {
      limits: { fileSize: 5_000_000, files: 1, fields: 8, fieldSize: 40_000, parts: 9 },
    }),
  )
  atualizar(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @UploadedFile() imagem?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoUnidade(__dirname);
      const removerFoto = corpo && typeof corpo === "object" && "removerFoto" in corpo ? String((corpo as { removerFoto?: string }).removerFoto) : undefined;
      return atualizarUnidade({ autorizacao, id, corpo, imagem, removerFoto }, this.deps(), esquema);
    });
  }

  @Get("unidades/:id/foto")
  async foto(@Param("id") id: string, @Res() res: any) {
    return this.chamar(async () => {
      const linhas = await this.pool.query<{ foto_chave: string | null }>(
        "select foto_chave from unidade where id = $1",
        [id],
      );
      const linha = linhas.rows[0];
      if (!linha || !linha.foto_chave) {
        throw new ErroHttp(404, "Foto não encontrada.");
      }
      const arquivo = await this.arquivos.obter({ chave: linha.foto_chave });
      if (!arquivo) {
        throw new ErroHttp(404, "Foto não encontrada.");
      }
      res.set("Content-Type", arquivo.tipo);
      res.send(arquivo.bytes);
    });
  }

  private deps() {
    return { pool: this.pool, portas: this.portas, arquivos: this.arquivos };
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
