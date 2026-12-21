import type { Pool } from "pg";
import { ErroHttp } from "./erro.ts";
import type { PortasAutenticacao } from "./portas.ts";
import { tokenDoBearer, resolverIdentidade } from "./guard.ts";
import type { Perfil } from "./perfil-mapper.ts";
import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  Inject,
  Injectable,
} from "@nestjs/common";

export type Dependencias = {
  pool: Pool;
  portas: PortasAutenticacao;
};

export async function exigirAdminOuGestor(
  autorizacao: string | undefined,
  deps: Dependencias,
): Promise<{ usuarioId: string; perfil: Perfil; clienteId: string | null }> {
  const token = tokenDoBearer(autorizacao);
  if (!token) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  const identidade = await deps.portas.verificarToken(token);
  if (!identidade?.sub) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  const resolvida = await resolverIdentidade(identidade, deps.portas);
  if (!resolvida.email) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  const usuario = await deps.pool.query<{
    id: string;
    perfil: string;
    situacao: string;
    cliente_id: string | null;
  }>("select id, perfil, situacao, cliente_id from usuario where conta_id = $1", [identidade.sub]);

  const row = usuario.rows[0];
  if (!row) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  const perfil = row.perfil as Perfil;
  if (perfil !== "admin" && perfil !== "gestor") {
    throw new ErroHttp(403, "Sem permissão.");
  }

  if (row.situacao === "bloqueado") {
    throw new ErroHttp(403, "Esta conta está inativa.");
  }

  return { usuarioId: row.id, perfil, clienteId: row.cliente_id };
}

@Injectable()
export class AdminGestorGuard implements CanActivate {
  constructor(
    @Inject("todasaude.pool") private readonly pool: Pool,
    @Inject("todasaude.portas") private readonly portas: PortasAutenticacao,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const pedido = contexto
      .switchToHttp()
      .getRequest<{ headers: { authorization?: string } }>();
    try {
      await exigirAdminOuGestor(
        pedido.headers.authorization,
        { pool: this.pool, portas: this.portas },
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

export async function verificarPermissaoCriar(
  atorPerfil: Perfil,
  alvoPerfil: Perfil,
): Promise<void> {
  if (atorPerfil === "gestor" && (alvoPerfil === "admin" || alvoPerfil === "gestor")) {
    throw new ErroHttp(403, "Gestor não pode criar usuários com perfil admin ou gestor.");
  }
}

export async function verificarPermissaoInativar(
  atorId: string,
  atorPerfil: Perfil,
  alvoId: string,
  alvoPerfil: Perfil,
  pool: Pool,
): Promise<void> {
  if (atorPerfil === "gestor" && (alvoPerfil === "admin" || alvoPerfil === "gestor")) {
    throw new ErroHttp(403, "Gestor não pode inativar usuários com perfil admin ou gestor.");
  }

  if (atorId === alvoId) {
    throw new ErroHttp(409, "Não é possível inativar a própria conta.");
  }

  if (atorPerfil === "admin" && alvoPerfil === "admin") {
    const adminsAtivos = await pool.query<{ count: number }>(
      `select count(*)::int as count from usuario where perfil = 'admin' and situacao = 'ativo'`,
    );
    if ((adminsAtivos.rows[0]?.count ?? 0) <= 1) {
      throw new ErroHttp(409, "Não é possível inativar o último administrador ativo.");
    }
  }
}