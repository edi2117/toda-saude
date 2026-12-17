import { randomUUID } from "node:crypto";
import { ErroHttp } from "../auth/erro.ts";
import type { Dependencias } from "../auth/guard.ts";
import { dobra } from "../texto.ts";
import {
  AGORA,
  type Agendamento,
  auditar,
  ehUuid,
  emTransacao,
  SELECT_AGENDAMENTO,
} from "./agenda.ts";
import { exigirEquipe } from "./equipe.ts";
import { type EsquemasAgenda, lerCorpo } from "./esquemas.ts";

export type PacienteAgenda = { id: string; nome: string; cpf: string };

export async function buscarPacientes(
  autorizacao: string | undefined,
  corpo: unknown,
  deps: Dependencias,
): Promise<PacienteAgenda[]> {
  const ator = await exigirEquipe(autorizacao, deps);
  const q = (corpo as { q?: unknown } | null | undefined)?.q;
  if (typeof q !== "string") throw new ErroHttp(400, "Busca inválida.");
  const termo = q.normalize("NFC").trim();
  if (termo.length < 3) throw new ErroHttp(400, "Digite ao menos 3 caracteres.");
  if (termo.length > 200) throw new ErroHttp(400, "Busca aceita no máximo 200 caracteres.");

  const digitos = termo.replace(/[.\-\s]/g, "");
  const porCpf = /^\d{3,}$/.test(digitos);
  const filtro = porCpf
    ? "cpf like $1 || '%'"
    : `${dobra("nome")} like '%' || ${dobra("$1::text")} || '%' escape '\\'`;
  const achados = await deps.pool.query<PacienteAgenda>(
    `select id, nome, cpf
     from paciente
     where ${filtro} and situacao = 'ativo' and unidade_id = $2
     order by nome, id
     limit 20`,
    [porCpf ? digitos : termo.replace(/[\\%_]/g, "\\$&"), ator.unidadeId],
  );
  await auditar(deps.pool, {
    autorId: ator.usuarioId,
    ficha: "paciente_busca",
    fichaId: ator.unidadeId,
    acao: "buscar",
    campo: "resultados",
    novo: String(achados.rows.length),
  });
  return achados.rows;
}

export async function listarConsultasDoPaciente(
  autorizacao: string | undefined,
  id: string,
  deps: Dependencias,
): Promise<Agendamento[]> {
  const ator = await exigirEquipe(autorizacao, deps);
  const naoEncontrado = new ErroHttp(404, "Paciente não encontrado.");
  if (!ehUuid(id)) throw naoEncontrado;
  const paciente = await deps.pool.query(
    "select 1 from paciente where id = $1 and unidade_id = $2 and situacao = 'ativo'",
    [id, ator.unidadeId],
  );
  if (paciente.rows.length === 0) throw naoEncontrado;

  const consultas = await deps.pool.query<Agendamento>(
    `${SELECT_AGENDAMENTO}
     where a.paciente_id = $1 and a.unidade_id = $2
       and a.situacao = 'agendado' and a.inicio > ${AGORA}
     order by a.inicio, a.id`,
    [id, ator.unidadeId],
  );
  await auditar(deps.pool, {
    autorId: ator.usuarioId,
    ficha: "paciente",
    fichaId: id,
    acao: "ler",
    campo: "agendamentos",
  });
  return consultas.rows;
}

export async function cadastrarPacienteRapido(
  pedido: { autorizacao?: string; corpo: unknown },
  deps: Dependencias,
  esquema: EsquemasAgenda["corpoPacienteRapido"],
): Promise<PacienteAgenda> {
  const ator = await exigirEquipe(pedido.autorizacao, deps);
  const corpo = lerCorpo(esquema, pedido.corpo);

  const criado = await emTransacao(deps.pool, async (cliente) => {
    const id = randomUUID();
    // sem o "do nothing", a violação do índice escreveria o CPF no log do banco
    const gravado = await cliente.query(
      `insert into paciente (id, nome, nascimento, cpf, telefone, origem, situacao, unidade_id)
       values ($1, $2, $3, $4, $5, 'equipe', 'ativo', $6)
       on conflict (cpf) do nothing
       returning id`,
      [id, corpo.nome, corpo.nascimento, corpo.cpf, corpo.telefone, ator.unidadeId],
    );
    if (gravado.rows.length === 0) return null;
    await auditar(cliente, {
      autorId: ator.usuarioId,
      ficha: "paciente",
      fichaId: id,
      acao: "criar",
    });
    return { id, nome: corpo.nome, cpf: corpo.cpf };
  });
  if (criado) return criado;

  const naUnidade = await deps.pool.query(
    "select 1 from paciente where cpf = $1 and unidade_id = $2 and situacao = 'ativo'",
    [corpo.cpf, ator.unidadeId],
  );
  const daUnidade = naUnidade.rows.length > 0;
  await auditar(deps.pool, {
    autorId: ator.usuarioId,
    ficha: "paciente",
    fichaId: ator.unidadeId,
    acao: "cadastro_recusado",
    campo: "cpf",
    novo: daUnidade ? "na_unidade" : "fora",
  });
  throw new ErroHttp(
    409,
    daUnidade
      ? "CPF já cadastrado na sua unidade."
      : "CPF já cadastrado. Peça à gestão para conferir a ficha e a unidade.",
  );
}
