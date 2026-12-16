import { Controller, Get, Headers, HttpException, Inject, Param } from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { tratarCatalogo } from "./catalogo.ts";

@Controller()
export class CbosController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Get("cbos")
  listar(@Headers("authorization") autorizacao?: string) {
    return this.chamar("/cbos", autorizacao);
  }

  @Get("cbos/:codigo")
  um(@Param("codigo") codigo: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(`/cbos/${encodeURIComponent(codigo)}`, autorizacao);
  }

  private async chamar(caminho: string, autorizacao?: string) {
    try {
      return await tratarCatalogo(
        { caminho, autorizacao },
        { pool: this.pool, portas: this.portas },
      );
    } catch (erro) {
      if (erro instanceof ErroHttp) {
        throw new HttpException({ mensagem: erro.message }, erro.status);
      }
      throw erro;
    }
  }
}
