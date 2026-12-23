import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  Inject,
  Injectable,
} from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { type AtorGestao, exigirGestaoLocal } from "../auth/guard.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";

const SEM_PERMISSAO = "Sem permissão para gerenciar pacientes.";

@Injectable()
export class PacienteGuard implements CanActivate {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const pedido = contexto
      .switchToHttp()
      .getRequest<{ headers: { authorization?: string }; atorGestao?: AtorGestao }>();
    try {
      pedido.atorGestao = await exigirGestaoLocal(
        pedido.headers.authorization,
        { pool: this.pool, portas: this.portas },
        SEM_PERMISSAO,
      );
      return true;
    } catch (erro) {
      if (erro instanceof ErroHttp) {
        throw new HttpException({ mensagem: erro.message }, erro.status);
      }
      throw erro;
    }
  }
}
