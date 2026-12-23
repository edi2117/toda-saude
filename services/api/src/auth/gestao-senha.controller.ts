import { randomUUID } from "node:crypto";
import { Body, Controller, Headers, HttpException, Inject, Logger, Put } from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "./erro.ts";
import {
  lerContaAutenticacao,
  lerErroHttp,
  parPapelPerfilValido,
  tokenDoBearer,
} from "./guard.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "./portas.ts";

const logger = new Logger("GestaoSenhaController");

@Controller()
export class GestaoSenhaController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Put("gestao/senha")
  trocar(
    @Headers("authorization") autorizacao: string | undefined,
    @Body() corpo: { senhaNova?: unknown },
  ) {
    return this.chamar(async () => {
      const token = tokenDoBearer(autorizacao);
      if (!token) {
        throw new ErroHttp(401, "Sessão inválida.");
      }

      const identidade = await this.portas.verificarToken(token);
      if (!identidade?.sub) {
        throw new ErroHttp(401, "Sessão inválida.");
      }

      const conta = await lerContaAutenticacao(identidade.sub, this.portas);
      const email = (conta.email ?? "").trim();
      const nome =
        (conta.nome ?? "").trim().replace(/\s+/g, " ") ||
        (conta.username ?? "").trim();
      if (!email || !nome) {
        throw new ErroHttp(401, "Sessão inválida.");
      }

      const papeis = conta.papeis ?? [];
      if (!papeis.includes("gestao") && !papeis.includes("gestao_unidade")) {
        throw new ErroHttp(403, "Sem permissão.");
      }

      const linha = await this.pool.query<{
        id: string;
        perfil: string;
        situacao: string;
      }>("select id, perfil, situacao from usuario where conta_id = $1", [
        identidade.sub,
      ]);
      const row = linha.rows[0];
      if (!row) {
        throw new ErroHttp(401, "Sessão inválida.");
      }
      if (!parPapelPerfilValido(papeis, row.perfil)) {
        throw new ErroHttp(403, "Sem permissão.");
      }
      if (row.situacao !== "ativo") {
        throw new ErroHttp(403, "Esta conta está inativa.");
      }
      if (conta.senhaTemporaria !== true) {
        throw new ErroHttp(403, "A senha desta conta já foi trocada.");
      }

      const senhaNova = typeof corpo?.senhaNova === "string" ? corpo.senhaNova : "";
      if (senhaNova.length < 8 || senhaNova.length > 128) {
        throw new ErroHttp(400, "A senha nova precisa ter de 8 a 128 caracteres.");
      }

      if (!this.portas.definirSenhaDefinitiva) {
        throw new ErroHttp(502, "Não foi possível atualizar a senha.");
      }
      try {
        await this.portas.definirSenhaDefinitiva(identidade.sub, senhaNova);
      } catch (erro) {
        const http = lerErroHttp(erro);
        if (http && http.status === 400) {
          throw new ErroHttp(400, http.message);
        }
        throw new ErroHttp(502, "Não foi possível atualizar a senha.");
      }

      try {
        await this.pool.query(
          `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao)
           values ($1, now(), $2, 'usuario', $2, 'trocar-senha')`,
          [randomUUID(), row.id],
        );
      } catch {
        logger.error(`Falha ao gravar auditoria trocar-senha conta_id=${identidade.sub}`);
      }

      return { ok: true };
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
