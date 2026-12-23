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
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { type AtorGestao, registrarConflitoDoGestor } from "../auth/guard.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { ARQUIVOS_UNIDADE, type PortasArquivo } from "./unidade.arquivos.ts";
import { UnidadeGuard } from "./unidade.guard.ts";
import {
  type ArquivoRecebido,
  atualizarUnidade,
  carregarCorpoUnidade,
  carregarCorpoUnidadeCriacao,
  criarUnidade,
  listarUnidades,
  obterFotoUnidade,
  obterUnidade,
} from "./unidade.service.ts";

type PedidoUnidade = {
  atorGestao?: AtorGestao;
  method?: string;
  path?: string;
  url?: string;
};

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
    @Req() pedido: PedidoUnidade,
    @Body() corpo: unknown,
    @UploadedFile() imagem?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoUnidadeCriacao(__dirname);
      return criarUnidade(
        { autorizacao, ator: pedido.atorGestao, corpo, imagem },
        this.deps(),
        esquema,
      );
    }, pedido);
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
    @Req() pedido: PedidoUnidade,
    @Param("id") id: string,
    @Body() corpo: unknown,
    @UploadedFile() imagem?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoUnidade(__dirname);
      const removerFoto =
        corpo && typeof corpo === "object" && "removerFoto" in corpo
          ? String((corpo as { removerFoto?: string }).removerFoto)
          : undefined;
      return atualizarUnidade(
        { autorizacao, ator: pedido.atorGestao, id, corpo, imagem, removerFoto },
        this.deps(),
        esquema,
      );
    }, pedido);
  }

  @Get("unidades/:id/foto")
  @UseGuards(UnidadeGuard)
  async foto(
    @Req() pedido: PedidoUnidade,
    @Param("id") id: string,
    @Headers("authorization") autorizacao: string | undefined,
    @Res() res: { set: (campo: string, valor: string) => void; send: (corpo: Buffer) => void },
  ) {
    return this.chamar(async () => {
      const arquivo = await obterFotoUnidade(autorizacao, id, this.deps(), pedido.atorGestao);
      res.set("Content-Type", arquivo.tipo);
      res.set("Cache-Control", "private, no-store");
      res.set("X-Content-Type-Options", "nosniff");
      res.send(arquivo.bytes);
    }, pedido);
  }

  private deps() {
    return { pool: this.pool, portas: this.portas, arquivos: this.arquivos };
  }

  private async chamar<T>(acao: () => Promise<T>, pedido?: PedidoUnidade): Promise<T> {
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
