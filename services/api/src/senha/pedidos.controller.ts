import { Body, Controller, Headers, HttpCode, HttpException, Inject, Ip, Post } from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL } from "../auth/portas.ts";
import { pedirNovaSenha } from "./pedidos.service.ts";

@Controller()
export class PedidosSenhaController {
  constructor(@Inject(POOL) private readonly pool: Pool) {}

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
