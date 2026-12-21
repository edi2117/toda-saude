import { Controller, Get, Headers, HttpException, Inject } from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { listarClientes } from "./clientes.service.ts";

@Controller()
export class ClientesController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Get("clientes")
  listar(@Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarClientes(autorizacao, this.deps()));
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
