import { Controller, Get, Headers, HttpException, Inject, Param } from "@nestjs/common";
import type { Pool } from "pg";
import type { Dependencias } from "../../../compartilhado/dependencias.ts";
import { ErroHttp } from "../../../compartilhado/erro.ts";
import { usuariosPg } from "../../../identidade/adaptadores/persistencia/usuarios.ts";
import { POOL, PORTAS, type PortasKeycloak } from "../../../identidade/dominio/portas.ts";
import { tratarCatalogo } from "../../aplicacao/catalogo.ts";
import { profissionaisPg } from "../persistencia/pg.ts";

@Controller()
export class CbosController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasKeycloak,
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
      return await tratarCatalogo({ caminho, autorizacao }, this.deps());
    } catch (erro) {
      if (erro instanceof ErroHttp) {
        throw new HttpException({ mensagem: erro.message }, erro.status);
      }
      throw erro;
    }
  }

  private deps(): Dependencias {
    return {
      usuarios: usuariosPg(this.pool),
      profissionais: profissionaisPg(this.pool),
      portas: this.portas,
    };
  }
}
