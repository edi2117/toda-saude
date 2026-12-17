import { ErroHttp } from "../auth/erro.ts";
import { abrirSessao, type Dependencias } from "../auth/guard.ts";

export type Ator = {
  usuarioId: string;
  profissionalId: string;
  unidadeId: string;
  unidadeNome: string;
};

export async function exigirEquipe(
  autorizacao: string | undefined,
  deps: Dependencias,
): Promise<Ator> {
  const sessao = await abrirSessao(autorizacao, deps);
  const linhas = await deps.pool.query<{
    id: string;
    unidade_id: string | null;
    unidade_nome: string | null;
  }>(
    `select p.id, p.unidade_id, n.nome as unidade_nome
     from profissional p
     left join unidade n on n.id = p.unidade_id
     where p.usuario_id = $1`,
    [sessao.usuarioId],
  );
  const ficha = linhas.rows[0];
  if (sessao.tipo !== "profissional" || !ficha) {
    throw new ErroHttp(403, "Só a equipe da unidade usa a agenda.");
  }
  if (sessao.situacao === "bloqueado") {
    throw new ErroHttp(403, "Esta conta está inativa.");
  }
  if (sessao.situacao !== "ativo") {
    throw new ErroHttp(403, "Defina a sua senha antes de usar a agenda.");
  }
  if (ficha.unidade_id === null || ficha.unidade_nome === null) {
    throw new ErroHttp(
      403,
      "Sua ficha não está ligada a uma unidade cadastrada. Peça à gestão para corrigir a unidade e salvar.",
    );
  }
  return {
    usuarioId: sessao.usuarioId,
    profissionalId: ficha.id,
    unidadeId: ficha.unidade_id,
    unidadeNome: ficha.unidade_nome,
  };
}
