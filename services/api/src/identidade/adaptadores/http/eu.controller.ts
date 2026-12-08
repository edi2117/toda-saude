import { Controller, Get, Headers, HttpException, Inject } from "@nestjs/common";
import type { Pool } from "pg";
import type { Dependencias } from "../../../compartilhado/dependencias.ts";
import { ErroHttp } from "../../../compartilhado/erro.ts";
import { profissionaisPg } from "../../../profissionais/adaptadores/persistencia/pg.ts";
import { POOL, PORTAS, type PortasKeycloak } from "../../dominio/portas.ts";
import { usuariosPg } from "../persistencia/usuarios.ts";
import { lerEu } from "../../aplicacao/eu.ts";

@Controller()
export class EuController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasKeycloak,
  ) {}

  @Get("eu")
  async eu(@Headers("authorization") autorizacao?: string) {
    try {
      return await lerEu(autorizacao, this.deps());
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
