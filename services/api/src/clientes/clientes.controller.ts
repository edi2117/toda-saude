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
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { ARQUIVOS_CLIENTE, type PortasArquivo } from "./clientes.arquivos.ts";
import {
  type ArquivoRecebido,
  alterarCliente,
  carregarCorpoCliente,
  criarCliente,
  listarClientes,
  obterCliente,
  obterFotoCliente,
} from "./clientes.service.ts";

@Controller()
export class ClientesController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
    @Inject(ARQUIVOS_CLIENTE) private readonly arquivos: PortasArquivo,
  ) {}

  @Get("clientes")
  listar(@Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarClientes(autorizacao, this.depsSemArquivo()));
  }

  @Post("clientes")
  @HttpCode(201)
  @UseInterceptors(
    FileInterceptor("imagem", {
      limits: { fileSize: 5_000_000, files: 1, fields: 5, fieldSize: 40_000, parts: 6 },
    }),
  )
  criar(
    @Body() corpo: unknown,
    @UploadedFile() imagem?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoCliente(__dirname);
      return criarCliente({ autorizacao, corpo, imagem }, this.deps(), esquema);
    });
  }

  @Get("clientes/:id")
  obter(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => obterCliente(autorizacao, id, this.depsSemArquivo()));
  }

  @Patch("clientes/:id")
  @UseInterceptors(
    FileInterceptor("imagem", {
      limits: { fileSize: 5_000_000, files: 1, fields: 5, fieldSize: 40_000, parts: 6 },
    }),
  )
  atualizar(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @UploadedFile() imagem?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoCliente(__dirname);
      return alterarCliente({ autorizacao, id, corpo, imagem }, this.deps(), esquema);
    });
  }

  @Get("clientes/:id/foto")
  async foto(
    @Param("id") id: string,
    @Headers("authorization") autorizacao: string | undefined,
    @Res() res: { set: (campo: string, valor: string) => void; send: (corpo: Buffer) => void },
  ) {
    return this.chamar(async () => {
      const arquivo = await obterFotoCliente(autorizacao, id, this.deps());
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
