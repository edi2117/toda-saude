import { Controller, Post, Headers, HttpCode, HttpStatus } from "@nestjs/common";
import { Res } from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "./erro.ts";
import type { PortasAutenticacao, IdentidadeToken } from "./portas.ts";
import { tokenDoBearer, resolverIdentidade } from "./guard.ts";
import type { Perfil } from "./perfil-mapper.ts";

type RespostaHttp = {
  status(codigo: number): { json(corpo: unknown): void };
};

function responder(
  res: RespostaHttp,
  status: number,
  erro: string,
  mensagem?: string,
): void {
  res.status(status).json(mensagem ? { erro, mensagem } : { erro });
}

type Dependencias = {
  pool: Pool;
  portas: PortasAutenticacao;
};

@Controller()
export class ValidarController {
  private deps: Dependencias;

  constructor(deps: Dependencias) {
    this.deps = deps;
  }

  @Post("v1/auth/validar")
  @HttpCode(HttpStatus.OK)
  async validar(@Headers("authorization") autorizacao: string, @Res() res: RespostaHttp): Promise<void> {
    const token = tokenDoBearer(autorizacao);
    if (!token) {
      responder(res, 401, "credenciais", "Sessão inválida.");
      return;
    }

    const identidade = await this.deps.portas.verificarToken(token);
    if (!identidade?.sub) {
      responder(res, 401, "credenciais", "Sessão inválida.");
      return;
    }

    const resolvida = await resolverIdentidade(identidade, this.deps.portas);
    if (!resolvida.email) {
      responder(res, 401, "credenciais", "Sessão inválida.");
      return;
    }

    const usuario = await this.deps.pool.query<{
      id: string;
      perfil: string;
      situacao: string;
    }>("select id, perfil, situacao from usuario where conta_id = $1", [identidade.sub]);

    const row = usuario.rows[0];
    if (!row) {
      responder(res, 401, "credenciais", "Sessão inválida.");
      return;
    }

    const perfil = row.perfil as Perfil;
    const situacao = row.situacao;

    if (situacao === "bloqueado") {
      responder(res, 403, "conta_inativa", "Esta conta está inativa.");
      return;
    }

    const acoesRequeridas = await this.deps.portas.lerAcoesRequeridas(identidade.sub);

    res.status(200).json({
      usuarioId: row.id,
      perfil,
      situacao,
      acoesRequeridas,
    });
  }
}

export function createValidarController(deps: Dependencias): ValidarController {
  return new ValidarController(deps);
}