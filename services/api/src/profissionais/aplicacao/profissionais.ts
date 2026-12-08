import type { Dependencias } from "../../compartilhado/dependencias.ts";
import { ErroHttp } from "../../compartilhado/erro.ts";
import { exigirGestao } from "../../identidade/aplicacao/sessao.ts";
import { derivarCbo } from "../dominio/cbo.ts";
import type { Ficha, ProfissionalGravado } from "../dominio/ficha.ts";
import { senhaTemporaria, type EsquemaCorpo } from "./criar.ts";

export async function listarProfissionais(
  autorizacao: string | undefined,
  deps: Dependencias,
): Promise<Ficha[]> {
  await exigirGestao(autorizacao, deps);
  return deps.profissionais.listar();
}

export async function obterProfissional(
  autorizacao: string | undefined,
  id: string,
  deps: Dependencias,
): Promise<Ficha> {
  await exigirGestao(autorizacao, deps);
  const linha = await deps.profissionais.buscar(id);
  if (!linha) throw new ErroHttp(404, "Profissional não encontrado.");
  return linha;
}

export async function atualizarProfissional(
  pedido: { autorizacao?: string; id: string; corpo: unknown },
  deps: Dependencias,
  esquema: EsquemaCorpo,
): Promise<Ficha> {
  const ator = await exigirGestao(pedido.autorizacao, deps);
  const lido = esquema.safeParse(pedido.corpo);
  if (!lido.success) {
    throw new ErroHttp(400, lido.error.issues[0]?.message ?? "Preencha Nome.");
  }
  const corpo = lido.data;
  const derivado = derivarCbo(corpo.cbo);
  if (!derivado) throw new ErroHttp(400, "CBO fora do catálogo.");
  const email = corpo.email.toLowerCase();

  const anterior = await deps.profissionais.atualizar(
    pedido.id,
    {
      id: pedido.id,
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
    },
    async (linha) => {
      try {
        await deps.portas.atualizarLogin({
          id: linha.keycloakId,
          email,
          username: email,
          papelAnterior: linha.papel,
          papelNovo: derivado.papel,
        });
      } catch (erro) {
        if (erro instanceof ErroHttp) throw erro;
        throw new ErroHttp(502, "Não foi possível atualizar o login.");
      }
    },
  );

  const ficha: Ficha = {
    id: anterior.id,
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
    situacao: anterior.situacao,
  };
  for (const mudanca of diferencas(anterior, corpo, derivado, email)) {
    await deps.usuarios.auditar({
      autorId: ator.usuarioId,
      fichaId: pedido.id,
      acao: "editar",
      campo: mudanca.campo,
      anterior: mudanca.anterior,
      novo: mudanca.novo,
    });
  }
  return ficha;
}

export async function emitirSenhaTemporaria(
  pedido: { autorizacao?: string; id: string },
  deps: Dependencias,
): Promise<{ senhaTemporaria: string }> {
  const ator = await exigirGestao(pedido.autorizacao, deps);
  const linha = await deps.profissionais.buscar(pedido.id);
  if (!linha) throw new ErroHttp(404, "Profissional não encontrado.");
  if (linha.situacao !== "convite_pendente") {
    throw new ErroHttp(409, "A senha já foi definida.");
  }
  const senha = senhaTemporaria();
  try {
    await deps.portas.definirSenhaTemporaria(linha.keycloakId, senha);
  } catch (erro) {
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(502, "Não foi possível atualizar o login.");
  }
  await deps.usuarios.auditar({
    autorId: ator.usuarioId,
    fichaId: linha.id,
    acao: "editar",
    campo: "senha_temporaria",
    anterior: null,
    novo: null,
  });
  return { senhaTemporaria: senha };
}

function diferencas(
  linha: ProfissionalGravado,
  corpo: {
    nome: string;
    cbo: string;
    numeroConselho: string;
    ufConselho: string;
    unidade: string;
    equipe: string;
    microarea: string;
  },
  derivado: { papel: string; conselho: string },
  email: string,
): { campo: string; anterior: string; novo: string }[] {
  const pares: [string, string, string][] = [
    ["nome", linha.nome, corpo.nome],
    ["email", linha.email, email],
    ["cbo", linha.cbo, corpo.cbo],
    ["papel", linha.papel, derivado.papel],
    ["conselho", linha.conselho, derivado.conselho],
    ["numeroConselho", linha.numeroConselho, corpo.numeroConselho],
    ["ufConselho", linha.ufConselho, corpo.ufConselho],
    ["unidade", linha.unidade, corpo.unidade],
    ["equipe", linha.equipe, corpo.equipe],
    ["microarea", linha.microarea, corpo.microarea],
  ];
  return pares.flatMap(([campo, anterior, novo]) => (anterior === novo ? [] : [{ campo, anterior, novo }]));
}
