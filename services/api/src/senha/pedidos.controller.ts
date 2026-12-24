import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpException,
  Inject,
  Ip,
  Param,
  Post,
} from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import {
  aprovarPedidoSenha,
  listarPedidosSenha,
  marcarPedidoSuspeito,
  pedirNovaSenha,
} from "./pedidos.service.ts";

@Controller()
export class PedidosSenhaController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Post("senha/esqueci")
  @HttpCode(202)
  pedir(
    @Headers("content-type") tipo: string | undefined,
    @Ip() ip: string | undefined,
    @Body() corpo: { email?: unknown } | undefined,
  ) {
    return this.chamar(async () => {
      if (tipo?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
        throw new ErroHttp(415, "Envie JSON.");
      }
      return pedirNovaSenha({ corpo, ip }, { pool: this.pool });
    });
  }

  @Get("pedidos-senha")
  listar(@Headers("authorization") autorizacao: string | undefined) {
    return this.chamar(() => listarPedidosSenha(autorizacao, this.deps()));
  }

  @Post("pedidos-senha/:id/aprovar")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  aprovar(
    @Headers("authorization") autorizacao: string | undefined,
    @Param("id") id: string,
    @Body() corpo: { conferencia?: unknown } | undefined,
  ) {
    return this.chamar(() => aprovarPedidoSenha({ autorizacao, id, corpo }, this.deps()));
  }

  @Post("pedidos-senha/:id/suspeito")
  @HttpCode(200)
  marcarSuspeito(
    @Headers("authorization") autorizacao: string | undefined,
    @Param("id") id: string,
  ) {
    return this.chamar(() => marcarPedidoSuspeito({ autorizacao, id }, this.deps()));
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
