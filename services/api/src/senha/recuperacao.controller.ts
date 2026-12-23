import { randomInt, randomUUID } from "node:crypto";
import { Body, Controller, HttpCode, HttpException, Inject, Post } from "@nestjs/common";
import type { Pool } from "pg";
import { POOL } from "../auth/portas.ts";
import { apagarChave, gravarJson, lerJson } from "../sessao/redis.ts";

type Pergunta = "nascimento" | "cpf" | "telefone" | "cns" | "nomeMae";

type LinhaPaciente = {
  pacienteId: string;
  usuarioId: string;
  contaId: string;
  nascimento: string;
  cpf: string;
  telefone: string;
  cns: string | null;
  nomeMae: string | null;
};

type Desafio = {
  pacienteId: string;
  usuarioId: string;
  contaId: string;
  pergunta: Pergunta;
  tentativas: number;
  verificado: boolean;
};

const PERGUNTAS: Record<Pergunta, string> = {
  nascimento: "Qual a sua data de nascimento?",
  cpf: "Qual o seu CPF?",
  telefone: "Qual o seu número de telefone cadastrado?",
  cns: "Qual o seu CNS?",
  nomeMae: "Qual o nome de sua mãe?",
};

const MENSAGEM_EQUIPE =
  "Fale com a equipe da sua unidade de saúde, caso tenha dúvidas. A equipe gera uma nova senha temporária para você entrar no app e criar a sua senha.";

const PREFIXO_CHAVE = "recuperacao_senha:";
const PREFIXO_BLOQUEIO = "recuperacao_senha_bloqueio:";
const VALIDADE_DESAFIO = 15 * 60;

function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

function normalizarNome(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function respostaConfere(pergunta: Pergunta, resposta: string, linha: LinhaPaciente): boolean {
  if (pergunta === "nomeMae") {
    return Boolean(linha.nomeMae?.trim()) && normalizarNome(resposta) === normalizarNome(linha.nomeMae ?? "");
  }
  const recebido = somenteDigitos(resposta);
  if (pergunta === "nascimento") {
    const esperado = somenteDigitos(linha.nascimento);
    if (esperado.length !== 8 || recebido.length !== 8) return false;
    const noFormatoDiaMesAno = `${esperado.slice(6, 8)}${esperado.slice(4, 6)}${esperado.slice(0, 4)}`;
    return recebido === esperado || recebido === noFormatoDiaMesAno;
  }
  if (pergunta === "cpf") return recebido === somenteDigitos(linha.cpf);
  if (pergunta === "telefone") {
    const esperado = somenteDigitos(linha.telefone);
    return recebido === esperado || recebido === `55${esperado}`;
  }
  if (pergunta === "cns") {
    return Boolean(linha.cns) && recebido === somenteDigitos(linha.cns ?? "");
  }
  return false;
}

async function urlDaAutenticacao(): Promise<string> {
  return (process.env.AUTENTICACAO_URL ?? "http://autenticacao:4020").replace(/\/$/, "");
}

@Controller("v1/senha")
export class RecuperacaoSenhaController {
  constructor(@Inject(POOL) private readonly pool: Pool) {}

  private async buscar(condicao: string, valor: string): Promise<LinhaPaciente | null> {
    const resultado = await this.pool.query<LinhaPaciente>(
      `select p.id as "pacienteId",
              u.id as "usuarioId",
              u.conta_id as "contaId",
              to_char(p.nascimento, 'YYYY-MM-DD') as nascimento,
              p.cpf,
              p.telefone,
              p.cns,
              p.nome_mae as "nomeMae"
       from usuario u
       join paciente p on p.usuario_id = u.id
       where ${condicao}
         and u.tipo = 'cidadao'
         and u.situacao = 'ativo'
         and p.situacao = 'ativo'
       limit 1`,
      [valor],
    );
    return resultado.rows[0] ?? null;
  }

  @Post("pergunta")
  @HttpCode(200)
  async pergunta(@Body() corpo: { email?: unknown }) {
    const email = typeof corpo?.email === "string" ? corpo.email.trim().toLowerCase() : "";
    if (!email || email.length > 160) {
      throw new HttpException({ mensagem: "Informe o e-mail." }, 400);
    }
    const linha = await this.buscar("lower(u.email) = lower($1)", email);
    if (!linha) {
      throw new HttpException({ mensagem: "E-mail não encontrado." }, 404);
    }
    const bloqueado = await lerJson<boolean>(`${PREFIXO_BLOQUEIO}${linha.pacienteId}`);
    if (bloqueado) {
      throw new HttpException({ erro: "bloqueado", mensagem: MENSAGEM_EQUIPE }, 400);
    }
    const disponiveis: Pergunta[] = ["nascimento", "cpf", "telefone"];
    if (linha.cns) disponiveis.push("cns");
    if (linha.nomeMae?.trim()) disponiveis.push("nomeMae");
    const pergunta = disponiveis[randomInt(disponiveis.length)] ?? "nascimento";
    const desafio = randomUUID();
    const gravou = await gravarJson(
      `${PREFIXO_CHAVE}${desafio}`,
      {
        pacienteId: linha.pacienteId,
        usuarioId: linha.usuarioId,
        contaId: linha.contaId,
        pergunta,
        tentativas: 0,
        verificado: false,
      } satisfies Desafio,
      VALIDADE_DESAFIO,
    );
    if (!gravou) {
      throw new HttpException({ mensagem: "Não foi possível iniciar a recuperação. Tente novamente." }, 503);
    }
    return { desafio, pergunta: { chave: pergunta, texto: PERGUNTAS[pergunta] } };
  }

  @Post("responder")
  @HttpCode(200)
  async responder(@Body() corpo: { desafio?: unknown; resposta?: unknown }) {
    const id = typeof corpo?.desafio === "string" ? corpo.desafio : "";
    const resposta = typeof corpo?.resposta === "string" ? corpo.resposta : "";
    if (!id || !resposta.trim()) {
      throw new HttpException({ mensagem: "Informe a resposta." }, 400);
    }
    const chave = `${PREFIXO_CHAVE}${id}`;
    const desafio = await lerJson<Desafio>(chave);
    if (!desafio) {
      throw new HttpException({ mensagem: "Tempo expirado. Comece de novo." }, 400);
    }
    if (desafio.verificado) return { ok: true };
    const linha = await this.buscar("p.id = $1", desafio.pacienteId);
    if (!linha) {
      await apagarChave(chave);
      throw new HttpException({ mensagem: "Não foi possível validar seus dados." }, 400);
    }
    if (!respostaConfere(desafio.pergunta, resposta, linha)) {
      desafio.tentativas += 1;
      if (desafio.tentativas >= 3) {
        await apagarChave(chave);
        await gravarJson(`${PREFIXO_BLOQUEIO}${desafio.pacienteId}`, true, VALIDADE_DESAFIO);
        throw new HttpException({ erro: "bloqueado", mensagem: MENSAGEM_EQUIPE }, 400);
      }
      await gravarJson(chave, desafio, VALIDADE_DESAFIO);
      throw new HttpException(
        {
          erro: "resposta",
          mensagem: "Resposta incorreta. Tente novamente.",
          restantes: 3 - desafio.tentativas,
        },
        400,
      );
    }
    desafio.verificado = true;
    const gravou = await gravarJson(chave, desafio, VALIDADE_DESAFIO);
    if (!gravou) {
      throw new HttpException({ mensagem: "Não foi possível validar seus dados." }, 503);
    }
    return { ok: true };
  }

  @Post("redefinir")
  @HttpCode(200)
  async redefinir(@Body() corpo: { desafio?: unknown; senhaNova?: unknown }) {
    const id = typeof corpo?.desafio === "string" ? corpo.desafio : "";
    const senhaNova = typeof corpo?.senhaNova === "string" ? corpo.senhaNova : "";
    if (!id) {
      throw new HttpException({ mensagem: "Recuperação inválida. Comece de novo." }, 400);
    }
    if (senhaNova.length < 8 || senhaNova.length > 128) {
      throw new HttpException({ mensagem: "A senha nova precisa ter de 8 a 128 caracteres." }, 400);
    }
    const chave = `${PREFIXO_CHAVE}${id}`;
    const desafio = await lerJson<Desafio>(chave);
    if (!desafio?.verificado) {
      throw new HttpException({ mensagem: "Responda à pergunta antes de definir a nova senha." }, 400);
    }
    const linha = await this.buscar("p.id = $1", desafio.pacienteId);
    if (!linha) {
      await apagarChave(chave);
      throw new HttpException({ mensagem: "Não foi possível validar seus dados." }, 400);
    }
    const base = await urlDaAutenticacao();
    let retorno: Response;
    try {
      retorno = await fetch(`${base}/v1/contas/${encodeURIComponent(linha.contaId)}/senha`, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "x-chave-interna": process.env.AUTENTICACAO_CHAVE ?? "",
        },
        body: JSON.stringify({ senha: senhaNova, temporaria: false }),
      });
    } catch {
      throw new HttpException({ mensagem: "Não foi possível alterar a senha. Tente novamente." }, 503);
    }
    if (!retorno.ok) {
      if (retorno.status === 400) {
        const json = (await retorno.json().catch(() => null)) as {
          codigo?: unknown;
          mensagem?: unknown;
        } | null;
        if (json?.codigo === "senha_repetida") {
          throw new HttpException(
            {
              mensagem:
                typeof json.mensagem === "string"
                  ? json.mensagem
                  : "A senha nova precisa ser diferente da temporária.",
            },
            400,
          );
        }
      }
      throw new HttpException({ mensagem: "Não foi possível alterar a senha. Tente novamente." }, 503);
    }
    await apagarChave(chave);
    await apagarChave(`${PREFIXO_BLOQUEIO}${linha.pacienteId}`);
    return { ok: true };
  }
}
