import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpException,
  Inject,
  Param,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import type { AtorGestao } from "../auth/guard.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { ARQUIVOS_CAMPANHA, type PortasArquivo } from "./arquivos.ts";
import { CampanhaGuard } from "./campanha.guard.ts";
import {
  type ArquivoRecebido,
  carregarCorpoCampanhaCriacao,
  criarCampanha,
  lerImagemCampanha,
  listarCampanhas,
} from "./campanhas.service.ts";
import { ImagemInvalidaFilter } from "./imagem.filter.ts";

@Controller()
export class CampanhasController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
    @Inject(ARQUIVOS_CAMPANHA) private readonly arquivos: PortasArquivo,
  ) {}

  @Get("campanhas")
  listar(@Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarCampanhas(autorizacao, this.deps()));
  }

  @Get("campanhas/:id/imagem")
  @Header("Cache-Control", "private, max-age=300")
  @Header("X-Content-Type-Options", "nosniff")
  async imagem(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    const { bytes, tipo } = await this.chamar(() =>
      lerImagemCampanha({ autorizacao, id }, this.deps()),
    );
    return new StreamableFile(bytes, { type: tipo, length: bytes.length });
  }

  @Post("campanhas")
  @HttpCode(201)
  @UseGuards(CampanhaGuard)
  @UseInterceptors(
    FileInterceptor("imagem", {
      limits: { fileSize: 5_000_000, files: 1, fields: 7, fieldSize: 40_000, parts: 8 },
    }),
  )
  @UseFilters(ImagemInvalidaFilter)
  criar(
    @Req() pedido: { atorGestao?: AtorGestao },
    @Body() corpo: unknown,
    @UploadedFile() imagem?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoCampanhaCriacao(__dirname);
      return criarCampanha(
        { autorizacao, ator: pedido.atorGestao, corpo, imagem },
        this.deps(),
        esquema,
      );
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
