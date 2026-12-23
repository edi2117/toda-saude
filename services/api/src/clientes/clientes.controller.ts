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
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import type { AtorGestao } from "../auth/guard.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { ARQUIVOS_CLIENTE, type PortasArquivo } from "./clientes.arquivos.ts";
import { ClientesGuard } from "./clientes.guard.ts";
import {
  type ArquivoRecebido,
  alterarCliente,
  carregarCorpoCliente,
  criarCliente,
  listarClientes,
  obterCliente,
  obterFotoCliente,
} from "./clientes.service.ts";

type PedidoComAtor = { atorGestao?: AtorGestao };

@UseGuards(ClientesGuard)
@Controller()
export class ClientesController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
    @Inject(ARQUIVOS_CLIENTE) private readonly arquivos: PortasArquivo,
  ) {}

  @Get("clientes")
  listar(@Req() pedido: PedidoComAtor, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarClientes(autorizacao, this.depsSemArquivo(), pedido.atorGestao));
  }

  @Post("clientes")
  @HttpCode(201)
  @UseInterceptors(
    FileInterceptor("imagem", {
      limits: { fileSize: 5_000_000, files: 1, fields: 5, fieldSize: 40_000, parts: 6 },
    }),
  )
  criar(
    @Req() pedido: PedidoComAtor,
    @Body() corpo: unknown,
    @UploadedFile() imagem?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoCliente(__dirname);
      return criarCliente(
        { autorizacao, ator: pedido.atorGestao, corpo, imagem },
        this.deps(),
        esquema,
      );
    });
  }

  @Get("clientes/:id")
  obter(
    @Req() pedido: PedidoComAtor,
    @Param("id") id: string,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(() =>
      obterCliente(autorizacao, id, this.depsSemArquivo(), pedido.atorGestao),
    );
  }

  @Patch("clientes/:id")
  @UseInterceptors(
    FileInterceptor("imagem", {
      limits: { fileSize: 5_000_000, files: 1, fields: 6, fieldSize: 40_000, parts: 7 },
    }),
  )
  atualizar(
    @Req() pedido: PedidoComAtor,
    @Param("id") id: string,
    @Body() corpo: unknown,
    @UploadedFile() imagem?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoCliente(__dirname);
      return alterarCliente(
        { autorizacao, ator: pedido.atorGestao, id, corpo, imagem },
        this.deps(),
        esquema,
      );
    });
  }

  @Get("clientes/:id/foto")
  async foto(
    @Req() pedido: PedidoComAtor,
    @Param("id") id: string,
    @Headers("authorization") autorizacao: string | undefined,
    @Res() res: { set: (campo: string, valor: string) => void; send: (corpo: Buffer) => void },
  ) {
    return this.chamar(async () => {
      const arquivo = await obterFotoCliente(autorizacao, id, this.deps(), pedido.atorGestao);
      res.set("Content-Type", arquivo.tipo);
      res.set("Cache-Control", "private, no-store");
      res.set("X-Content-Type-Options", "nosniff");
      res.send(arquivo.bytes);
    });
  }

  private deps() {
    return { pool: this.pool, portas: this.portas, arquivos: this.arquivos };
  }

  private depsSemArquivo() {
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
