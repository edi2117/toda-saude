import { randomInt, randomUUID } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Dependencias } from "../../compartilhado/dependencias.ts";
import { ErroHttp } from "../../compartilhado/erro.ts";
import { exigirGestao } from "../../identidade/aplicacao/sessao.ts";
import { derivarCbo } from "../dominio/cbo.ts";

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

type Corpo = {
  nome: string;
  email: string;
  cbo: string;
  numeroConselho: string;
  ufConselho: string;
  unidade: string;
  equipe: string;
  microarea: string;
};

export type EsquemaCorpo = {
  safeParse(
    valor: unknown,
  ):
    | { success: true; data: Corpo }
    | { success: false; error: { issues: { message?: string }[] } };
};

export function senhaTemporaria(): string {
  let senha = "";
  for (let i = 0; i < 16; i += 1) {
    senha += ALFABETO[randomInt(ALFABETO.length)];
  }
  return senha;
}

const importarModulo = new Function(
  "especificador",
  "return import(especificador)",
) as (especificador: string) => Promise<{ corpoProfissional: EsquemaCorpo }>;

export function carregarCorpoProfissional(diretorio: string): Promise<EsquemaCorpo> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/profissional.ts");
  return importarModulo(pathToFileURL(arquivo).href).then(
    (modulo) => modulo.corpoProfissional,
  );
}

export async function criarProfissional(
  pedido: { autorizacao?: string; corpo: unknown },
  deps: Dependencias,
  esquema: EsquemaCorpo,
) {
  const ator = await exigirGestao(pedido.autorizacao, deps);
  const lido = esquema.safeParse(pedido.corpo);
  if (!lido.success) {
    throw new ErroHttp(400, lido.error.issues[0]?.message ?? "Preencha Nome.");
  }
  const corpo = lido.data;
  const derivado = derivarCbo(corpo.cbo);
  if (!derivado) {
    throw new ErroHttp(400, "CBO fora do catálogo.");
  }

  const email = corpo.email.toLowerCase();
  const repetido = await deps.profissionais.tipoDoEmail(email);
  if (repetido) {
    throw new ErroHttp(409, `E-mail já cadastrado como ${repetido}.`);
  }
  const conselhoRepetido = await deps.profissionais.conselhoEmUso(
    derivado.conselho,
    corpo.ufConselho,
    corpo.numeroConselho,
  );
  if (conselhoRepetido) {
    throw new ErroHttp(409, "Número de conselho já cadastrado.");
  }

  const senha = senhaTemporaria();
  let loginId: string;
  try {
    const criado = await deps.portas.criarUsuario({
      username: email,
      email,
      nome: corpo.nome,
      papel: derivado.papel,
      senha,
    });
    loginId = criado.id;
  } catch (erro) {
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(502, "Não foi possível criar o login.");
  }

  const usuarioId = randomUUID();
  const profissionalId = randomUUID();
  try {
    await deps.profissionais.inserir({
      usuarioId,
      profissionalId,
      loginId,
      email,
      nome: corpo.nome,
      cbo: corpo.cbo,
      papel: derivado.papel,
      conselho: derivado.conselho,
      numeroConselho: corpo.numeroConselho,
      ufConselho: corpo.ufConselho,
      unidade: corpo.unidade,
      equipe: corpo.equipe,
      microarea: corpo.microarea,
    });
  } catch {
    try {
      await deps.portas.apagarUsuario(loginId);
    } catch {
      // o 502 abaixo é a resposta mesmo se o apagar falhar
    }
    throw new ErroHttp(502, "Não foi possível criar o login.");
  }

  await deps.usuarios.auditar({
    autorId: ator.usuarioId,
    fichaId: profissionalId,
    acao: "criar",
    campo: null,
    anterior: null,
    novo: null,
  });

  return {
    id: profissionalId,
    nome: corpo.nome,
    email,
    cbo: corpo.cbo,
    papel: derivado.papel,
    conselho: derivado.conselho,
    numeroConselho: corpo.numeroConselho,
    ufConselho: corpo.ufConselho,
    unidade: corpo.unidade,
    equipe: corpo.equipe,
    microarea: corpo.microarea,
    situacao: "convite_pendente",
    senhaTemporaria: senha,
  };
}
