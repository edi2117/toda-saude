import { timingSafeEqual } from "node:crypto";
import { HttpException } from "@nestjs/common";
import { ContaAusente, ConflitoConta, SenhaRepetida } from "../../aplicacao/contas";

export const DEPS = "todasaude.autenticacao.deps";
export const CONFIG = "todasaude.autenticacao.config";

export type Configuracao = {
  chaveInterna: string;
  recuperacaoDireta: boolean;
};

export function tokenDoBearer(autorizacao: string | undefined): string {
  if (!autorizacao) return "";
  const partes = autorizacao.split(" ");
  if (partes.length !== 2 || partes[0] !== "Bearer" || !partes[1]) return "";
  return partes[1];
}

export function chaveConfere(recebida: string | undefined, esperada: string): boolean {
  if (!esperada || !recebida || recebida.length !== esperada.length) return false;
  return timingSafeEqual(Buffer.from(recebida), Buffer.from(esperada));
}

export function responderErro(erro: unknown): never {
  if (erro instanceof ConflitoConta) {
    throw new HttpException({ mensagem: erro.message }, 409);
  }
  if (erro instanceof ContaAusente) {
    throw new HttpException({ mensagem: erro.message }, 404);
  }
  if (erro instanceof SenhaRepetida) {
    throw new HttpException({ mensagem: erro.message, codigo: "senha_repetida" }, 400);
  }
  throw erro;
}
