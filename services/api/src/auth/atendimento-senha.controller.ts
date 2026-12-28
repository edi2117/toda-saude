import { randomUUID } from "node:crypto";
import { Body, Controller, Headers, HttpException, Inject, Logger, Put } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "./erro.ts";
import {
  lerContaAutenticacao,
  lerErroHttp,
  PAPEIS_CLINICOS,
  parPapelPerfilValido,
  tokenDoBearer,
} from "./guard.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "./portas.ts";

const logger = new Logger("AtendimentoSenhaController");

const TETO_TROCAS = 3;
let trocasEmCurso = 0;

type PortasComSenha = PortasAutenticacao &
  Required<Pick<PortasAutenticacao, "definirSenhaDefinitiva">>;

type Troca = {
  contaId: string;
  usuarioId: string;
  senhaNova: string;
};

@Controller()
export class AtendimentoSenhaController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Put("atendimento/senha")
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

      const conta = await lerContaAutenticacao(identidade.sub, this.portas, 5_000).catch(
        (erro: unknown) => recusarLeitura(erro, identidade.sub),
      );
      const papeis = conta.papeis ?? [];
      if (!papeis.some((papel) => PAPEIS_CLINICOS.has(papel))) {
        throw new ErroHttp(403, "Sem permissão.");
      }

      const row = await this.lerUsuarioLocal(identidade.sub);
      if (!row) {
        throw new ErroHttp(401, "Sessão inválida.");
      }
      if (!parPapelPerfilValido(papeis, row.perfil)) {
        throw new ErroHttp(403, "Sem permissão.");
      }
      if (!situacaoPermiteTroca(row.situacao)) {
        throw new ErroHttp(403, "Esta conta está inativa.");
      }
      if (conta.senhaTemporaria !== true) {
        throw new ErroHttp(403, "A senha desta conta já foi trocada.");
      }

      const senhaNova = typeof corpo?.senhaNova === "string" ? corpo.senhaNova : "";
      if (senhaNova.length < 8 || senhaNova.length > 128) {
        throw new ErroHttp(400, "A senha nova precisa ter de 8 a 128 caracteres.");
      }

      const portas = this.portas;
      if (!temSenhaDefinitiva(portas)) {
        throw new ErroHttp(502, "Não foi possível atualizar a senha.");
      }

      if (trocasEmCurso >= TETO_TROCAS) {
        throw new ErroHttp(
          409,
          "Muitas trocas de senha ao mesmo tempo. Tente de novo em instantes.",
        );
      }
      trocasEmCurso += 1;
      try {
        const confirmada = await this.gravar(portas, {
          contaId: identidade.sub,
          usuarioId: row.id,
          senhaNova,
        });
        if (!confirmada) {
          logger.warn(`Troca de senha sem confirmação conta_id=${identidade.sub}`);
          await this.auditar("trocar-senha-incerta", row.id, identidade.sub);
          throw new ErroHttp(502, "Não foi possível atualizar a senha.");
        }
        await this.auditar("trocar-senha", row.id, identidade.sub);
      } finally {
        trocasEmCurso -= 1;
      }

      return { ok: true };
    });
  }

  private async lerUsuarioLocal(contaId: string) {
    try {
      const linha = await this.pool.query<{
        id: string;
        perfil: string;
        situacao: string;
      }>("select id, perfil, situacao from usuario where conta_id = $1", [contaId]);
      return linha.rows[0];
    } catch (erro) {
      throw naoFoiPossivelSalvar("leitura do usuário", contaId, erro);
    }
  }

  /** Devolve `false` quando a senha pode ter sido gravada sem confirmação. */
  private async gravar(portas: PortasComSenha, troca: Troca): Promise<boolean> {
    let cliente: PoolClient;
    try {
      cliente = await this.pool.connect();
    } catch (erro) {
      throw naoFoiPossivelSalvar("conexão", troca.contaId, erro);
    }

    let incerto = false;
    let descartar = false;
    let quedaDaConexao: unknown;
    // Sem ouvinte, a queda da conexão durante a espera pela autenticação derruba o processo.
    const aoCairConexao = (erro: unknown) => {
      descartar = true;
      quedaDaConexao = erro;
    };
    cliente.on("error", aoCairConexao);

    try {
      await cliente.query("begin");
      await cliente.query("set local statement_timeout = '5s'");

      const travada = await cliente.query<{ situacao: string }>(
        "select situacao from usuario where id = $1 for update nowait",
        [troca.usuarioId],
      );
      const situacao = travada.rows[0]?.situacao;
      if (!situacaoPermiteTroca(situacao)) {
        throw new ErroHttp(403, "Esta conta está inativa.");
      }

      const conta = await lerContaAutenticacao(troca.contaId, portas, 5_000).catch(
        (erro: unknown) => recusarLeitura(erro, troca.contaId),
      );
      if (conta.senhaTemporaria !== true) {
        throw new ErroHttp(403, "A senha desta conta já foi trocada.");
      }

      if (situacao === "convite_pendente") {
        await this.concluirConvite(cliente, troca.usuarioId);
      }

      // Sem conexão não há lock: outra troca da mesma conta pode estar em curso.
      if (descartar) {
        throw naoFoiPossivelSalvar("conexão", troca.contaId, quedaDaConexao);
      }

      try {
        await portas.definirSenhaDefinitiva(troca.contaId, troca.senhaNova, 10_000);
      } catch (erro) {
        const http = lerErroHttp(erro);
        if (http?.status === 400) {
          throw new ErroHttp(400, http.message);
        }
        incerto = true;
        throw erro;
      }

      try {
        await cliente.query("commit");
      } catch (erro) {
        incerto = true;
        descartar = true;
        throw erro;
      }
      return true;
    } catch (erro) {
      try {
        await cliente.query("rollback");
      } catch {
        descartar = true;
      }
      if (incerto) return false;
      if (erro instanceof ErroHttp) throw erro;
      if ((erro as { code?: unknown } | null)?.code === "55P03") {
        throw new ErroHttp(
          409,
          "Esta conta está sendo atualizada. Tente de novo em instantes.",
        );
      }
      throw naoFoiPossivelSalvar("transação", troca.contaId, erro);
    } finally {
      cliente.off("error", aoCairConexao);
      cliente.release(descartar);
    }
  }

  private async concluirConvite(cliente: PoolClient, usuarioId: string): Promise<void> {
    const atualizado = await cliente.query(
      "update usuario set situacao = 'ativo' where id = $1 and situacao = 'convite_pendente'",
      [usuarioId],
    );
    if ((atualizado.rowCount ?? 0) === 0) return;

    const profissional = await cliente.query<{ id: string }>(
      "select id from profissional where usuario_id = $1",
      [usuarioId],
    );
    const ficha = profissional.rows[0];
    if (!ficha) return;

    await cliente.query(
      `insert into auditoria (
         id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
       ) values ($1, now(), $2, 'profissional', $3, 'editar', 'situacao', 'convite_pendente', 'ativo')`,
      [randomUUID(), usuarioId, ficha.id],
    );
  }

  private async auditar(
    acao: "trocar-senha" | "trocar-senha-incerta",
    usuarioId: string,
    contaId: string,
  ): Promise<void> {
    try {
      await this.pool.query(
        `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao)
         values ($1, now(), $2, 'usuario', $2, $3)`,
        [randomUUID(), usuarioId, acao],
      );
    } catch {
      logger.error(`Falha ao gravar auditoria ${acao} conta_id=${contaId}`);
    }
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

function situacaoPermiteTroca(situacao: string | undefined): boolean {
  return situacao === "ativo" || situacao === "convite_pendente";
}

function temSenhaDefinitiva(portas: PortasAutenticacao): portas is PortasComSenha {
  return typeof portas.definirSenhaDefinitiva === "function";
}

/** Loga a etapa e só o código do erro: a mensagem do banco pode trazer dado da ficha. */
function naoFoiPossivelSalvar(etapa: string, contaId: string, erro: unknown): ErroHttp {
  const codigo = lerErroHttp(erro)?.status ?? (erro as { code?: unknown } | null)?.code;
  logger.error(
    `Troca de senha não iniciada etapa=${etapa} conta_id=${contaId} codigo=${String(codigo ?? "sem código")}`,
  );
  return new ErroHttp(409, "Não foi possível salvar agora. Tente de novo em instantes.");
}

function recusarLeitura(erro: unknown, contaId: string): never {
  const http = lerErroHttp(erro);
  if (http && http.status < 500) throw erro;
  throw naoFoiPossivelSalvar("leitura da conta", contaId, erro);
}
