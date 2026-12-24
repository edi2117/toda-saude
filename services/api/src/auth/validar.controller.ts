import { Controller, Post, Headers, HttpCode, HttpStatus, Inject, Res } from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "./erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "./portas.ts";
import {
  lerContaAutenticacao,
  lerErroHttp,
  parPapelPerfilValido,
  resolverIdentidade,
  tokenDoBearer,
} from "./guard.ts";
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

@Controller()
export class ValidarController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Post("v1/auth/validar")
  @HttpCode(HttpStatus.OK)
  async validar(
    @Headers("authorization") autorizacao: string,
    @Res() res: RespostaHttp,
  ): Promise<void> {
    const token = tokenDoBearer(autorizacao);
    if (!token) {
      responder(res, 401, "credenciais", "Sessão inválida.");
      return;
    }

    const identidade = await this.portas.verificarToken(token);
    if (!identidade?.sub) {
      responder(res, 401, "credenciais", "Sessão inválida.");
      return;
    }

    const usuario = await this.pool.query<{
      id: string;
      perfil: string;
      situacao: string;
      clienteId: string | null;
      clienteNome: string | null;
    }>(
      `select u.id,
              u.perfil,
              u.situacao,
              u.cliente_id as "clienteId",
              c.nome as "clienteNome"
         from usuario u
         left join cliente c on c.id = u.cliente_id
        where u.conta_id = $1`,
      [identidade.sub],
    );

    const row = usuario.rows[0];
    if (!row) {
      responder(res, 401, "credenciais", "Sessão inválida.");
      return;
    }

    const perfil = row.perfil as Perfil;
    const situacao = row.situacao;

    if (perfil === "admin" || perfil === "gestor" || perfil === "profissional") {
      let conta;
      try {
        conta = await lerContaAutenticacao(identidade.sub, this.portas);
      } catch (erro) {
        const http = lerErroHttp(erro);
        responder(
          res,
          http ? http.status : 502,
          "autenticacao",
          http ? http.message : "Não foi possível confirmar o login.",
        );
        return;
      }
      if (!parPapelPerfilValido(conta.papeis ?? [], perfil)) {
        responder(res, 403, "sem_permissao", "Sem permissão.");
        return;
      }
    } else {
      let resolvida;
      try {
        resolvida = await resolverIdentidade(identidade, this.portas);
      } catch (erro) {
        const http = lerErroHttp(erro);
        responder(
          res,
          http ? http.status : 502,
          "autenticacao",
          http ? http.message : "Não foi possível confirmar o login.",
        );
        return;
      }
      if (!resolvida.email) {
        responder(res, 401, "credenciais", "Sessão inválida.");
        return;
      }
    }

    if (situacao === "bloqueado") {
      responder(res, 403, "conta_inativa", "Esta conta está inativa.");
      return;
    }

    let acoesRequeridas: string[];
    try {
      acoesRequeridas = await this.portas.lerAcoesRequeridas(identidade.sub);
    } catch (erro) {
      const http = lerErroHttp(erro);
      responder(
        res,
        http ? http.status : 502,
        "autenticacao",
        http ? http.message : "Não foi possível confirmar o login.",
      );
      return;
    }

    const clienteId = perfil === "gestor" ? (row.clienteId ?? null) : null;
    const clienteNome = perfil === "gestor" ? (row.clienteNome ?? null) : null;

    res.status(200).json({
      usuarioId: row.id,
      perfil,
      situacao,
      acoesRequeridas,
      clienteId,
      clienteNome,
    });
  }
}
