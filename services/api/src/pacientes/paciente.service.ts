import { randomUUID } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { type Dependencias, exigirGestao, recusarClienteIdNaAlteracao } from "../auth/guard.ts";
import { resolverClienteDoCadastro } from "../clientes/clientes.service.ts";
import { senhaTemporaria } from "../profissionais/criar.ts";

const SEM_PERMISSAO = "Sem permissão para gerenciar pacientes.";
const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ConvenioPaciente = {
  id: string;
  plano: string;
  numeroCarteira: string;
  titular: string | null;
  validade: string | null;
  ativo: boolean;
  atualizadoEm: string;
};

export type Paciente = {
  id: string;
  usuarioId: string | null;
  nome: string;
  nascimento: string;
  cpf: string;
  telefone: string;
  email: string;
  nomeMae: string | null;
  sexo: "feminino" | "masculino" | "outro" | null;
  tipoSanguineo: string | null;
  cns: string | null;
  cep: string | null;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  municipio: string;
  uf: string | null;
  fotoChave: string | null;
  origem: "autocadastro" | "equipe";
  situacao: "ativo" | "inativo";
  unidadeId: string | null;
  unidadeNome: string | null;
  clienteId: string;
  clienteNome: string;
  motivoInativacao: string | null;
  convenio: ConvenioPaciente | null;
  criadoEm: string;
  senhaTemporaria?: string;
};

type DadosPacienteValidado = {
  nome: string;
  nascimento: string;
  cpf: string;
  telefone: string;
  email: string;
  nomeMae: string | null;
  sexo: "feminino" | "masculino" | "outro" | null;
  tipoSanguineo: string | null;
  cns: string | null;
  cep: string | null;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  municipio: string;
  uf: string | null;
  unidadeId: string | null;
  criarAcesso: boolean;
  clienteId?: string;
};

type DadosSituacaoValidado = {
  situacao: "ativo" | "inativo";
  motivo: string | null;
};

type DadosConvenioValidado = {
  plano: string;
  numeroCarteira: string;
  titular: string | null;
  validade: string | null;
  ativo: boolean;
};

export type EsquemaSeguro<T> = {
  safeParse(
    valor: unknown,
  ):
    | { success: true; data: T }
    | { success: false; error: { issues: { message?: string }[] } };
};

export type EsquemasPaciente = {
  corpoPaciente: EsquemaSeguro<DadosPacienteValidado>;
  corpoPacienteCriacao: EsquemaSeguro<DadosPacienteValidado>;
  corpoSituacaoPaciente: EsquemaSeguro<DadosSituacaoValidado>;
  corpoConvenioPaciente: EsquemaSeguro<DadosConvenioValidado>;
};

const importarModulo = new Function(
  "especificador",
  "return import(especificador)",
) as (especificador: string) => Promise<EsquemasPaciente>;

export function carregarEsquemasPaciente(diretorio: string): Promise<EsquemasPaciente> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/paciente.ts");
  return importarModulo(pathToFileURL(arquivo).href);
}

type LinhaPaciente = {
  id: string;
  usuarioId: string | null;
  nome: string;
  nascimento: string;
  cpf: string;
  telefone: string;
  email: string;
  nomeMae: string | null;
  sexo: "feminino" | "masculino" | "outro" | null;
  tipoSanguineo: string | null;
  cns: string | null;
  cep: string | null;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  municipio: string;
  uf: string | null;
  fotoChave: string | null;
  origem: "autocadastro" | "equipe";
  situacao: "ativo" | "inativo";
  unidadeId: string | null;
  unidadeNome: string | null;
  clienteId: string;
  clienteNome: string;
  motivoInativacao: string | null;
  criadoEm: string;
  convenioId: string | null;
  convenioPlano: string | null;
  convenioCarteira: string | null;
  convenioTitular: string | null;
  convenioValidade: string | null;
  convenioAtivo: boolean | null;
  convenioAtualizadoEm: string | null;
};

const SELECT_PACIENTE = `
  select
    p.id,
    p.usuario_id as "usuarioId",
    p.nome,
    to_char(p.nascimento, 'YYYY-MM-DD') as nascimento,
    p.cpf,
    p.telefone,
    p.email,
    p.nome_mae as "nomeMae",
    p.sexo,
    p.tipo_sanguineo as "tipoSanguineo",
    p.cns,
    p.cep,
    p.logradouro,
    p.numero,
    p.complemento,
    p.bairro,
    p.municipio,
    p.uf,
    p.foto_chave as "fotoChave",
    p.origem,
    p.situacao,
    p.unidade_id as "unidadeId",
    u.nome as "unidadeNome",
    p.cliente_id as "clienteId",
    cli.nome as "clienteNome",
    p.motivo_inativacao as "motivoInativacao",
    to_char(p.criado_em, 'YYYY-MM-DD"T"HH24:MI:SS."Z"') as "criadoEm",
    c.id as "convenioId",
    c.plano as "convenioPlano",
    c.numero_carteira as "convenioCarteira",
    c.titular as "convenioTitular",
    to_char(c.validade, 'YYYY-MM-DD') as "convenioValidade",
    c.ativo as "convenioAtivo",
    to_char(c.atualizado_em, 'YYYY-MM-DD"T"HH24:MI:SS."Z"') as "convenioAtualizadoEm"
  from paciente p
  left join unidade u on u.id = p.unidade_id
  join cliente cli on cli.id = p.cliente_id
  left join paciente_convenio c on c.paciente_id = p.id
`;

function mapearPaciente(linha: LinhaPaciente): Paciente {
  return {
    id: linha.id,
    usuarioId: linha.usuarioId,
    nome: linha.nome,
    nascimento: linha.nascimento,
    cpf: linha.cpf,
    telefone: linha.telefone,
    email: linha.email,
    nomeMae: linha.nomeMae,
    sexo: linha.sexo,
    tipoSanguineo: linha.tipoSanguineo,
    cns: linha.cns,
    cep: linha.cep,
    logradouro: linha.logradouro,
    numero: linha.numero,
    complemento: linha.complemento,
    bairro: linha.bairro,
    municipio: linha.municipio,
    uf: linha.uf,
    fotoChave: linha.fotoChave,
    origem: linha.origem,
    situacao: linha.situacao,
    unidadeId: linha.unidadeId,
    unidadeNome: linha.unidadeNome,
    clienteId: linha.clienteId,
    clienteNome: linha.clienteNome,
    motivoInativacao: linha.motivoInativacao,
    criadoEm: linha.criadoEm,
    convenio:
      linha.convenioId && linha.convenioPlano && linha.convenioCarteira
        ? {
            id: linha.convenioId,
            plano: linha.convenioPlano,
            numeroCarteira: linha.convenioCarteira,
            titular: linha.convenioTitular,
            validade: linha.convenioValidade,
            ativo: Boolean(linha.convenioAtivo),
            atualizadoEm: linha.convenioAtualizadoEm ?? linha.criadoEm,
          }
        : null,
  };
}

async function lerPacientePorId(pool: Pool | PoolClient, id: string): Promise<Paciente | null> {
  if (!REGEX_UUID.test(id)) return null;
  const resultado = await pool.query<LinhaPaciente>(`${SELECT_PACIENTE} where p.id = $1`, [id]);
  const linha = resultado.rows[0];
  return linha ? mapearPaciente(linha) : null;
}

export async function listarPacientes(
  autorizacao: string | undefined,
  deps: Dependencias,
  busca?: unknown,
  situacao?: unknown,
): Promise<Paciente[]> {
  await exigirGestao(autorizacao, deps, SEM_PERMISSAO);
  if (busca !== undefined && typeof busca !== "string") {
    throw new ErroHttp(400, "Busca inválida.");
  }
  if (situacao !== undefined && situacao !== "" && situacao !== "ativo" && situacao !== "inativo") {
    throw new ErroHttp(400, "Situação inválida.");
  }

  const texto = (busca ?? "").normalize("NFC").trim();
  if (texto.length > 200) {
    throw new ErroHttp(400, "Busca aceita no máximo 200 caracteres.");
  }

  const filtros: string[] = [];
  const valores: unknown[] = [];

  if (situacao === "ativo" || situacao === "inativo") {
    valores.push(situacao);
    filtros.push(`p.situacao = $${valores.length}`);
  }

  if (texto !== "") {
    const trecho = texto.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
    const digitos = texto.replace(/\D/g, "");
    valores.push(trecho);
    const idxTexto = valores.length;

    const dobra = (coluna: string) =>
      `translate(lower(normalize(coalesce(${coluna}, ''), NFC)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')` +
      ` like '%' || translate(lower(normalize($${idxTexto}, NFC)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') || '%' escape '\\'`;

    const partes = [dobra("p.nome"), dobra("p.email"), dobra("c.plano")];
    if (digitos.length > 0) {
      valores.push(`%${digitos}%`);
      const idxDig = valores.length;
      partes.push(`p.cpf like $${idxDig}`);
      partes.push(`coalesce(p.cns, '') like $${idxDig}`);
    }
    filtros.push(`(${partes.join(" or ")})`);
  }

  const where = filtros.length > 0 ? `where ${filtros.join(" and ")}` : "";
  const resultado = await deps.pool.query<LinhaPaciente>(
    `${SELECT_PACIENTE} ${where} order by p.nome, p.id`,
    valores,
  );
  return resultado.rows.map(mapearPaciente);
}

export async function obterPaciente(
  autorizacao: string | undefined,
  id: string,
  deps: Dependencias,
): Promise<Paciente> {
  await exigirGestao(autorizacao, deps, SEM_PERMISSAO);
  const paciente = await lerPacientePorId(deps.pool, id);
  if (!paciente) throw new ErroHttp(404, "Paciente não encontrado.");
  return paciente;
}

async function verificarUnicidadePaciente(
  cliente: PoolClient,
  dados: { cpf: string; email: string; cns: string | null; unidadeId: string | null },
  ignorarId?: string,
): Promise<void> {
  const filtroId = ignorarId ? " and id <> $2" : "";

  const dupCpf = await cliente.query(
    `select id from paciente where cpf = $1${filtroId} limit 1`,
    ignorarId ? [dados.cpf, ignorarId] : [dados.cpf],
  );
  if (dupCpf.rows[0]) throw new ErroHttp(409, "Já existe paciente com este CPF.");

  const dupEmail = await cliente.query(
    `select id from paciente where lower(email) = lower($1)${filtroId} limit 1`,
    ignorarId ? [dados.email, ignorarId] : [dados.email],
  );
  if (dupEmail.rows[0]) throw new ErroHttp(409, "Já existe paciente com este e-mail.");

  if (dados.cns) {
    const dupCns = await cliente.query(
      `select id from paciente where cns = $1${filtroId} limit 1`,
      ignorarId ? [dados.cns, ignorarId] : [dados.cns],
    );
    if (dupCns.rows[0]) throw new ErroHttp(409, "Já existe paciente com este CNS.");
  }

}

async function conferirUnidadeDoPaciente(
  cliente: PoolClient,
  unidadeId: string | null,
  clienteId: string,
): Promise<void> {
  if (!unidadeId) return;
  const un = await cliente.query<{ id: string; cliente_id: string }>(
    "select id, cliente_id from unidade where id = $1 limit 1",
    [unidadeId],
  );
  if (!un.rows[0]) throw new ErroHttp(400, "Unidade informada não existe.");
  if (un.rows[0].cliente_id !== clienteId) {
    throw new ErroHttp(404, "Unidade não encontrada.");
  }
}

export async function criarPaciente(
  pedido: { autorizacao?: string; corpo: unknown },
  deps: Dependencias,
  esquemas: EsquemasPaciente,
): Promise<Paciente> {
  const ator = await exigirGestao(pedido.autorizacao, deps, SEM_PERMISSAO);
  const validado = esquemas.corpoPacienteCriacao.safeParse(pedido.corpo);
  if (!validado.success) {
    const primeira = validado.error.issues[0];
    throw new ErroHttp(400, primeira?.message ?? "Dados do paciente inválidos.");
  }
  const corpo = validado.data;
  const clienteId = await resolverClienteDoCadastro(
    deps.pool,
    { perfil: "admin", clienteId: null },
    corpo.clienteId,
  );
  const id = randomUUID();
  let senhaGerada: string | null = null;
  let contaCriadaId: string | null = null;
  const cliente = await deps.pool.connect();
  try {
    await cliente.query("begin");
    await conferirUnidadeDoPaciente(cliente, corpo.unidadeId, clienteId);
    await verificarUnicidadePaciente(cliente, corpo);

    let usuarioId: string | null = null;
    if (corpo.criarAcesso) {
      const usuarioExistente = await cliente.query<{ id: string }>(
        "select id from usuario where lower(email) = lower($1) limit 1",
        [corpo.email],
      );
      if (usuarioExistente.rows[0]) {
        throw new ErroHttp(409, "E-mail já possui conta de usuário vinculada.");
      }
      senhaGerada = senhaTemporaria();
      const criada = await deps.portas.criarUsuario({
        username: corpo.email,
        email: corpo.email,
        nome: corpo.nome,
        papel: "cidadao",
        senha: senhaGerada,
      });
      contaCriadaId = criada.id;
      usuarioId = randomUUID();
      await cliente.query(
        `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
         values ($1, $2, $3, $4, 'cidadao', 'ativo', 'paciente', $5)`,
        [usuarioId, contaCriadaId, corpo.email, corpo.nome, clienteId],
      );
    }

    await cliente.query(
      `insert into paciente (
         id, usuario_id, nome, nascimento, cpf, telefone, email,
         sexo, tipo_sanguineo, cns, cep, logradouro, numero, complemento,
         bairro, municipio, uf, foto_chave, origem, situacao, unidade_id, nome_mae, cliente_id
       ) values (
         $1, $2, $3, $4, $5, $6, $7,
         $8, $9, $10, $11, $12, $13, $14,
         $15, $16, $17, null, 'equipe', 'ativo', $18, $19, $20
       )`,
      [
        id,
        usuarioId,
        corpo.nome,
        corpo.nascimento,
        corpo.cpf,
        corpo.telefone,
        corpo.email,
        corpo.sexo,
        corpo.tipoSanguineo,
        corpo.cns,
        corpo.cep,
        corpo.logradouro,
        corpo.numero,
        corpo.complemento,
        corpo.bairro,
        corpo.municipio,
        corpo.uf,
        corpo.unidadeId,
        corpo.nomeMae,
        clienteId,
      ],
    );

    await cliente.query(
      `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo)
       values ($1, now(), $2, 'paciente', $3, 'criar', null, null, null)`,
      [randomUUID(), ator.usuarioId, id],
    );

    await cliente.query("commit");
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // transação já encerrada
    }
    if (contaCriadaId) {
      await deps.portas.apagarUsuario(contaCriadaId).catch(() => undefined);
    }
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(503, "Não foi possível cadastrar o paciente.");
  } finally {
    cliente.release();
  }

  const criado = await lerPacientePorId(deps.pool, id);
  if (!criado) throw new ErroHttp(503, "Não foi possível carregar o paciente criado.");
  return senhaGerada ? { ...criado, senhaTemporaria: senhaGerada } : criado;
}

export async function atualizarPaciente(
  pedido: {
    autorizacao?: string;
    id: string;
    corpo: unknown;
  },
  deps: Dependencias,
  esquemas: EsquemasPaciente,
): Promise<Paciente> {
  const ator = await exigirGestao(pedido.autorizacao, deps, SEM_PERMISSAO);
  if (!REGEX_UUID.test(pedido.id)) throw new ErroHttp(404, "Paciente não encontrado.");
  recusarClienteIdNaAlteracao(pedido.corpo);

  const validado = esquemas.corpoPaciente.safeParse(pedido.corpo);
  if (!validado.success) {
    const primeira = validado.error.issues[0];
    throw new ErroHttp(400, primeira?.message ?? "Dados do paciente inválidos.");
  }
  const corpo = validado.data;
  const cliente = await deps.pool.connect();

  try {
    await cliente.query("begin");
    const atualRes = await cliente.query<{
      id: string;
      usuario_id: string | null;
      nome: string;
      nascimento: string;
      cpf: string;
      telefone: string;
      email: string;
      nome_mae: string | null;
      sexo: string | null;
      tipo_sanguineo: string | null;
      cns: string | null;
      cep: string | null;
      logradouro: string;
      numero: string;
      complemento: string | null;
      bairro: string;
      municipio: string;
      uf: string | null;
      unidade_id: string | null;
      cliente_id: string;
    }>(
      `select id, usuario_id, nome, to_char(nascimento, 'YYYY-MM-DD') as nascimento,
              cpf, telefone, email, nome_mae, sexo, tipo_sanguineo, cns, cep, logradouro,
              numero, complemento, bairro, municipio, uf, unidade_id, cliente_id
       from paciente where id = $1 for update`,
      [pedido.id],
    );
    const atual = atualRes.rows[0];
    if (!atual) throw new ErroHttp(404, "Paciente não encontrado.");

    await conferirUnidadeDoPaciente(cliente, corpo.unidadeId, atual.cliente_id);
    await verificarUnicidadePaciente(cliente, corpo, pedido.id);

    await cliente.query(
      `update paciente set
         nome = $2,
         nascimento = $3,
         cpf = $4,
         telefone = $5,
         email = $6,
         sexo = $7,
         tipo_sanguineo = $8,
         cns = $9,
         cep = $10,
         logradouro = $11,
         numero = $12,
         complemento = $13,
         bairro = $14,
         municipio = $15,
         uf = $16,
         unidade_id = $17,
         nome_mae = $18
       where id = $1`,
      [
        pedido.id,
        corpo.nome,
        corpo.nascimento,
        corpo.cpf,
        corpo.telefone,
        corpo.email,
        corpo.sexo,
        corpo.tipoSanguineo,
        corpo.cns,
        corpo.cep,
        corpo.logradouro,
        corpo.numero,
        corpo.complemento,
        corpo.bairro,
        corpo.municipio,
        corpo.uf,
        corpo.unidadeId,
        corpo.nomeMae,
      ],
    );

    const pares: [string, string | null, string | null][] = [
      ["nome", atual.nome, corpo.nome],
      ["nascimento", atual.nascimento, corpo.nascimento],
      ["cpf", atual.cpf, corpo.cpf],
      ["telefone", atual.telefone, corpo.telefone],
      ["email", atual.email, corpo.email],
      ["nome_mae", atual.nome_mae, corpo.nomeMae],
      ["sexo", atual.sexo, corpo.sexo],
      ["tipo_sanguineo", atual.tipo_sanguineo, corpo.tipoSanguineo],
      ["cns", atual.cns, corpo.cns],
      ["cep", atual.cep, corpo.cep],
      ["logradouro", atual.logradouro, corpo.logradouro],
      ["numero", atual.numero, corpo.numero],
      ["complemento", atual.complemento, corpo.complemento],
      ["bairro", atual.bairro, corpo.bairro],
      ["municipio", atual.municipio, corpo.municipio],
      ["uf", atual.uf, corpo.uf],
      ["unidade_id", atual.unidade_id, corpo.unidadeId],
    ];
    for (const [campo, anterior, novo] of pares) {
      if ((anterior ?? null) !== (novo ?? null)) {
        await cliente.query(
          `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo)
           values ($1, now(), $2, 'paciente', $3, 'editar', $4, $5, $6)`,
          [randomUUID(), ator.usuarioId, pedido.id, campo, anterior, novo],
        );
      }
    }

    await cliente.query("commit");
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // transação já encerrada
    }
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(503, "Não foi possível atualizar o paciente.");
  } finally {
    cliente.release();
  }

  const atualizado = await lerPacientePorId(deps.pool, pedido.id);
  if (!atualizado) throw new ErroHttp(404, "Paciente não encontrado.");
  return atualizado;
}

export async function alterarSituacaoPaciente(
  pedido: { autorizacao?: string; id: string; corpo: unknown },
  deps: Dependencias,
  esquemas: EsquemasPaciente,
): Promise<Paciente> {
  const ator = await exigirGestao(pedido.autorizacao, deps, SEM_PERMISSAO);
  if (!REGEX_UUID.test(pedido.id)) throw new ErroHttp(404, "Paciente não encontrado.");
  recusarClienteIdNaAlteracao(pedido.corpo);

  const validado = esquemas.corpoSituacaoPaciente.safeParse(pedido.corpo);
  if (!validado.success) {
    const primeira = validado.error.issues[0];
    throw new ErroHttp(400, primeira?.message ?? "Situação inválida.");
  }
  const { situacao, motivo } = validado.data;

  const cliente = await deps.pool.connect();
  try {
    await cliente.query("begin");
    const atualRes = await cliente.query<{
      id: string;
      usuario_id: string | null;
      situacao: "ativo" | "inativo";
    }>("select id, usuario_id, situacao from paciente where id = $1 for update", [pedido.id]);
    const atual = atualRes.rows[0];
    if (!atual) throw new ErroHttp(404, "Paciente não encontrado.");

    if (atual.usuario_id && atual.usuario_id === ator.usuarioId && situacao === "inativo") {
      throw new ErroHttp(422, "Você não pode desativar sua própria conta.");
    }

    if (situacao === "inativo") {
      await cliente.query(
        `update paciente set
           situacao = 'inativo',
           motivo_inativacao = $2,
           inativado_em = now(),
           inativado_por = $3
         where id = $1`,
        [pedido.id, motivo ?? "Desativado pela gestão", ator.usuarioId],
      );
      if (atual.usuario_id) {
        await cliente.query("update usuario set situacao = 'bloqueado' where id = $1", [atual.usuario_id]);
      }
    } else {
      await cliente.query(
        `update paciente set
           situacao = 'ativo',
           motivo_inativacao = null,
           inativado_em = null,
           inativado_por = null
         where id = $1`,
        [pedido.id],
      );
      if (atual.usuario_id) {
        await cliente.query("update usuario set situacao = 'ativo' where id = $1", [atual.usuario_id]);
      }
    }

    if (atual.situacao !== situacao) {
      await cliente.query(
        `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo)
         values ($1, now(), $2, 'paciente', $3, $4, 'situacao', $5, $6)`,
        [
          randomUUID(),
          ator.usuarioId,
          pedido.id,
          situacao === "ativo" ? "ativar" : "inativar",
          atual.situacao,
          situacao,
        ],
      );
    }

    await cliente.query("commit");
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // transação já encerrada
    }
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(503, "Não foi possível alterar o status do paciente.");
  } finally {
    cliente.release();
  }

  const atualizado = await lerPacientePorId(deps.pool, pedido.id);
  if (!atualizado) throw new ErroHttp(404, "Paciente não encontrado.");
  return atualizado;
}

export async function emitirSenhaTemporariaPaciente(
  pedido: { autorizacao?: string; id: string },
  deps: Dependencias,
): Promise<{ senhaTemporaria: string }> {
  const ator = await exigirGestao(pedido.autorizacao, deps, SEM_PERMISSAO);
  if (!REGEX_UUID.test(pedido.id)) throw new ErroHttp(404, "Paciente não encontrado.");

  let contaCriadaId: string | null = null;
  let senha = "";
  const cliente = await deps.pool.connect();
  try {
    await cliente.query("begin");
    const atualRes = await cliente.query<{
      id: string;
      usuario_id: string | null;
      nome: string;
      email: string;
      cliente_id: string;
      conta_id: string | null;
    }>(
      `select p.id, p.usuario_id, p.nome, p.email, p.cliente_id, u.conta_id
       from paciente p
       left join usuario u on u.id = p.usuario_id
       where p.id = $1
       for update of p`,
      [pedido.id],
    );
    const atual = atualRes.rows[0];
    if (!atual) throw new ErroHttp(404, "Paciente não encontrado.");

    senha = senhaTemporaria();

    if (!atual.usuario_id) {
      const usuarioExistente = await cliente.query<{ id: string }>(
        "select id from usuario where lower(email) = lower($1) limit 1",
        [atual.email],
      );
      if (usuarioExistente.rows[0]) {
        throw new ErroHttp(409, "E-mail já possui conta de usuário vinculada.");
      }
      let criada: { id: string };
      try {
        criada = await deps.portas.criarUsuario({
          username: atual.email,
          email: atual.email,
          nome: atual.nome,
          papel: "cidadao",
          senha,
        });
      } catch (erro) {
        if (erro instanceof ErroHttp) throw erro;
        throw new ErroHttp(502, "Não foi possível criar o login.");
      }
      contaCriadaId = criada.id;
      const usuarioId = randomUUID();
      await cliente.query(
        `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
         values ($1, $2, $3, $4, 'cidadao', 'ativo', 'paciente', $5)`,
        [usuarioId, contaCriadaId, atual.email, atual.nome, atual.cliente_id],
      );
      await cliente.query("update paciente set usuario_id = $2 where id = $1", [pedido.id, usuarioId]);
    } else {
      if (!atual.conta_id) {
        throw new ErroHttp(502, "Conta de acesso do paciente está incompleta.");
      }
      try {
        await deps.portas.definirSenhaTemporaria(atual.conta_id, senha);
      } catch (erro) {
        if (erro instanceof ErroHttp) throw erro;
        throw new ErroHttp(502, "Não foi possível atualizar o login.");
      }
    }

    await cliente.query(
      `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo)
       values ($1, now(), $2, 'paciente', $3, 'editar', 'senha_temporaria', null, null)`,
      [randomUUID(), ator.usuarioId, pedido.id],
    );

    await cliente.query("commit");
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // transação já encerrada
    }
    if (contaCriadaId) {
      await deps.portas.apagarUsuario(contaCriadaId).catch(() => undefined);
    }
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(503, "Não foi possível emitir a senha temporária.");
  } finally {
    cliente.release();
  }

  return { senhaTemporaria: senha };
}

export async function salvarConvenioPaciente(
  pedido: { autorizacao?: string; id: string; corpo: unknown },
  deps: Dependencias,
  esquemas: EsquemasPaciente,
): Promise<ConvenioPaciente> {
  const ator = await exigirGestao(pedido.autorizacao, deps, SEM_PERMISSAO);
  if (!REGEX_UUID.test(pedido.id)) throw new ErroHttp(404, "Paciente não encontrado.");
  recusarClienteIdNaAlteracao(pedido.corpo);

  const validado = esquemas.corpoConvenioPaciente.safeParse(pedido.corpo);
  if (!validado.success) {
    const primeira = validado.error.issues[0];
    throw new ErroHttp(400, primeira?.message ?? "Dados do convênio inválidos.");
  }
  const corpo = validado.data;

  const cliente = await deps.pool.connect();
  let convenioId: string = randomUUID();
  try {
    await cliente.query("begin");
    const paciente = await cliente.query("select id from paciente where id = $1 for update", [pedido.id]);
    if (!paciente.rows[0]) throw new ErroHttp(404, "Paciente não encontrado.");

    const existente = await cliente.query<{ id: string }>(
      "select id from paciente_convenio where paciente_id = $1 for update",
      [pedido.id],
    );
    if (existente.rows[0]) {
      convenioId = existente.rows[0].id;
      await cliente.query(
        `update paciente_convenio set
           plano = $2,
           numero_carteira = $3,
           titular = $4,
           validade = $5::date,
           ativo = $6,
           atualizado_em = now()
         where id = $1`,
        [convenioId, corpo.plano, corpo.numeroCarteira, corpo.titular, corpo.validade, corpo.ativo],
      );
    } else {
      await cliente.query(
        `insert into paciente_convenio (
           id, paciente_id, plano, numero_carteira, titular, validade, ativo, atualizado_em
         ) values ($1, $2, $3, $4, $5, $6::date, $7, now())`,
        [convenioId, pedido.id, corpo.plano, corpo.numeroCarteira, corpo.titular, corpo.validade, corpo.ativo],
      );
    }

    await cliente.query(
      `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo)
       values ($1, now(), $2, 'paciente', $3, 'editar', 'convenio', null, $4)`,
      [randomUUID(), ator.usuarioId, pedido.id, corpo.plano],
    );

    await cliente.query("commit");
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // transação já encerrada
    }
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(503, "Não foi possível salvar o convênio.");
  } finally {
    cliente.release();
  }

  const linha = await deps.pool.query<{
    id: string;
    plano: string;
    numero_carteira: string;
    titular: string | null;
    validade: string | null;
    ativo: boolean;
    atualizado_em: string;
  }>(
    `select id, plano, numero_carteira, titular,
            to_char(validade, 'YYYY-MM-DD') as validade,
            ativo,
            to_char(atualizado_em, 'YYYY-MM-DD"T"HH24:MI:SS."Z"') as atualizado_em
     from paciente_convenio where id = $1`,
    [convenioId],
  );
  const c = linha.rows[0];
  if (!c) throw new ErroHttp(503, "Não foi possível carregar o convênio.");
  return {
    id: c.id,
    plano: c.plano,
    numeroCarteira: c.numero_carteira,
    titular: c.titular,
    validade: c.validade,
    ativo: c.ativo,
    atualizadoEm: c.atualizado_em,
  };
}
