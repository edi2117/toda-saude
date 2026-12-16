import { Controller, Get, Headers, HttpException, Inject } from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "./auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "./auth/portas.ts";
import { lerEu } from "./eu.ts";

@Controller()
export class EuController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Get("eu")
  async eu(@Headers("authorization") autorizacao?: string) {
    try {
      return await lerEu(autorizacao, { pool: this.pool, portas: this.portas });
    } catch (erro) {
      if (erro instanceof ErroHttp) {
        throw new HttpException({ mensagem: erro.message }, erro.status);
      }
      throw erro;
    }
  }
}
