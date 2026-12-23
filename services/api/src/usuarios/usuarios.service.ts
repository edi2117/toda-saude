import { randomInt, randomUUID } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { exigirAdminOuGestor, verificarPermissaoCriar, verificarPermissaoInativar } from "../auth/guard-admin-gestor.ts";
import {
  recusarClienteDoAdministrador,
  resolverClienteDoCadastro,
} from "../clientes/clientes.service.ts";
import { perfilParaPapel, derivarPapelProfissional } from "../auth/perfil-mapper.ts";
import type { PortasAutenticacao } from "../auth/portas.ts";
import { type AtorGestao, type Dependencias, escopoDoCliente } from "../auth/guard.ts";

export type DependenciasUsuarios = Dependencias & { autenticacao: PortasAutenticacao };

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export type Perfil = "paciente" | "profissional" | "admin" | "gestor";

export type CorpoComum = {
  nome: string;
  nascimento: string;
  cpf: string;
  sexo: "M" | "F" | "O";
  telefone: string;
  email: string;
  clienteId?: string;
};

export type CorpoPaciente = CorpoComum & {
  perfil: "paciente";
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  municipio: string;
  uf: string;
  cep: string;
  cns: string | null;
};

export type CorpoProfissional = CorpoComum & {
  perfil: "profissional";
  cbo: string;
  conselho: string;
  numeroConselho: string;
  ufConselho: string;
  unidade: string;
  equipe: string;
  microarea: string;
  tipoVinculo: "autonomo" | "clt" | "socio" | "cooperado" | "estatutario" | "residente";
  cns: string | null;
};

export type CorpoGestao = CorpoComum & {
  perfil: "admin" | "gestor";
};

export type CorpoUsuario = CorpoPaciente | CorpoProfissional | CorpoGestao;

export type UsuarioLista = {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
  situacao: string;
  motivoInativacao: string | null;
  inativadoEm: string | null;
  inativadoPor: string | null;
  clienteId: string | null;
  clienteNome: string | null;
};

export type RespostaCriarUsuario = {
  usuario: UsuarioLista;
  ficha: {
    id: string;
    nome: string;
    email: string;
    situacao: string;
  } | null;
  senhaTemporaria: string;
};

function senhaTemporaria(): string {
  let senha = "";
  for (let i = 0; i < 16; i += 1) {
    senha += ALFABETO[randomInt(ALFABETO.length)];
  }
  return senha;
}

const importarModulo = new Function(
  "especificador",
  "return import(especificador)",
) as (especificador: string) => Promise<{ corpoUsuarioCriacao: any }>;

export function carregarCorpoUsuario(diretorio: string): Promise<any> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/usuarios.ts");
  return importarModulo(pathToFileURL(arquivo).href).then(
    (modulo) => modulo.corpoUsuarioCriacao,
  );
}

function mensagemUnica(restricaoNome: string | undefined): string | undefined {
  if (restricaoNome === "usuario_email_key") return "E-mail já cadastrado.";
  if (restricaoNome === "paciente_cpf_key") return "CPF já cadastrado.";
  if (restricaoNome === "paciente_cns_key") return "CNS já cadastrado.";
  if (restricaoNome === "profissional_cpf_key") return "CPF já cadastrado.";
  if (restricaoNome === "profissional_cns_key") return "CNS já cadastrado.";
  if (restricaoNome === "profissional_conselho_uf_conselho_numero_conselho_key") {
    return "Número de conselho já cadastrado.";
  }
  return undefined;
}

function nomeRestricao(erro: unknown): string | undefined {
  if (typeof erro !== "object" || erro === null || !("code" in erro)) return undefined;
  if ((erro as { code?: string }).code !== "23505") return undefined;
  return (erro as { constraint?: string }).constraint;
}

function cpfValido(digitosCpf: string): boolean {
  if (!/^\d{11}$/.test(digitosCpf) || /^(\d)\1{10}$/.test(digitosCpf)) return false;
  const nums = digitosCpf.split("").map(Number);
  let soma = 0;
  for (let i = 0; i < 9; i += 1) soma += nums[i] * (10 - i);
  let digito = (soma * 10) % 11;
  if (digito === 10) digito = 0;
  if (digito !== nums[9]) return false;
  soma = 0;
  for (let i = 0; i < 10; i += 1) soma += nums[i] * (11 - i);
  digito = (soma * 10) % 11;
  if (digito === 10) digito = 0;
  return digito === nums[10];
}

function hojeSaoPaulo(agora = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(agora);
  const ano = partes.find((parte) => parte.type === "year")?.value ?? "";
  const mes = partes.find((parte) => parte.type === "month")?.value ?? "";
  const dia = partes.find((parte) => parte.type === "day")?.value ?? "";
  return `${ano}-${mes}-${dia}`;
}

function dataCalendario(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [ano, mes, dia] = iso.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia;
}

export async function criarUsuario(
  pedido: { autorizacao?: string; ator?: AtorGestao; corpo: unknown },
  deps: DependenciasUsuarios,
  esquema: any,
) {
  const ator = pedido.ator ?? (await exigirAdminOuGestor(pedido.autorizacao, deps));
  const lido = esquema.safeParse(pedido.corpo);
  if (!lido.success) {
    throw new ErroHttp(400, lido.error.issues[0]?.message ?? "Corpo inválido.");
  }
  const corpo = lido.data as CorpoUsuario;
  const email = corpo.email.toLowerCase();

  await verificarPermissaoCriar(ator.perfil as Perfil, corpo.perfil);

  let clienteId: string | null = null;
  if (corpo.perfil === "admin") {
    recusarClienteDoAdministrador(corpo.clienteId);
  } else {
    clienteId = await resolverClienteDoCadastro(deps.pool, ator, corpo.clienteId);
  }

  const repetido = await deps.pool.query<{ tipo: string }>(
    "select tipo from usuario where lower(email) = $1",
    [email],
  );
  if (repetido.rows[0]) {
    throw new ErroHttp(409, `E-mail já cadastrado como ${repetido.rows[0].tipo}.`);
  }

  let papelExterno: string;
  let fichaId: string | null = null;
  let fichaSituacao: string | null = null;

  if (corpo.perfil === "paciente") {
    papelExterno = "cidadao";
    const cpf = corpo.cpf.replace(/\D/g, "");
    if (!cpfValido(cpf)) throw new ErroHttp(400, "CPF inválido.");
    const cpfRepetido = await deps.pool.query("select id from paciente where cpf = $1", [cpf]);
    if ((cpfRepetido.rowCount ?? 0) > 0) throw new ErroHttp(409, "CPF já cadastrado.");
    if (corpo.cns) {
      const cnsRepetido = await deps.pool.query("select id from paciente where cns = $1", [corpo.cns]);
      if ((cnsRepetido.rowCount ?? 0) > 0) throw new ErroHttp(409, "CNS já cadastrado.");
    }
    const nascimento = corpo.nascimento;
    if (!dataCalendario(nascimento) || nascimento > hojeSaoPaulo()) {
      throw new ErroHttp(400, "Data de nascimento inválida.");
    }
  } else if (corpo.perfil === "profissional") {
    const derivado = await derivarPapelProfissional(corpo.cbo, deps.pool);
    papelExterno = derivado.papel;
    const cpf = corpo.cpf.replace(/\D/g, "");
    if (!cpfValido(cpf)) throw new ErroHttp(400, "CPF inválido.");
    const cpfRepetido = await deps.pool.query("select id from profissional where cpf = $1", [cpf]);
    if ((cpfRepetido.rowCount ?? 0) > 0) throw new ErroHttp(409, "CPF já cadastrado.");
    if (corpo.cns) {
      const cnsRepetido = await deps.pool.query("select id from profissional where cns = $1", [corpo.cns]);
      if ((cnsRepetido.rowCount ?? 0) > 0) throw new ErroHttp(409, "CNS já cadastrado.");
    }
    const conselhoRepetido = await deps.pool.query(
      `select id from profissional where conselho = $1 and uf_conselho = $2 and numero_conselho = $3`,
      [derivado.conselho, corpo.ufConselho, corpo.numeroConselho],
    );
    if ((conselhoRepetido.rowCount ?? 0) > 0) {
      throw new ErroHttp(409, "Número de conselho já cadastrado.");
    }
    const nascimento = corpo.nascimento;
    if (!dataCalendario(nascimento) || nascimento > hojeSaoPaulo()) {
      throw new ErroHttp(400, "Data de nascimento inválida.");
    }
  } else {
    papelExterno = perfilParaPapel(corpo.perfil as Perfil);
  }

  const senha = senhaTemporaria();
  let contaId: string;
  try {
    const criado = await deps.autenticacao.criarUsuario({
      username: email,
      email,
      nome: corpo.nome,
      papel: papelExterno,
      senha,
    });
    contaId = criado.id;
  } catch (erro) {
    if (erro instanceof ErroHttp) {
      if (erro.status === 409) {
        console.error("Conta externa sem usuário local. /gestao/usuarios");
      }
      throw erro;
    }
    throw new ErroHttp(502, "Não foi possível criar o login.");
  }

  const usuarioId = randomUUID();
  let cliente: PoolClient | undefined;
  try {
    cliente = await deps.pool.connect();
    await cliente.query("begin");

    await cliente.query(
      `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       values ($1, $2, $3, $4, $5, 'ativo', $6, $7)`,
      [usuarioId, contaId, email, corpo.nome, tipoLegadoDoPerfil(corpo.perfil), corpo.perfil, clienteId],
    );

    if (corpo.perfil === "paciente") {
      fichaId = randomUUID();
      await cliente.query(
        `insert into paciente (
           id, usuario_id, nome, nascimento, cpf, telefone, email,
           logradouro, numero, complemento, bairro, municipio, uf,
           cns, tipo_sanguineo, foto_chave, origem, situacao, unidade_id,
           motivo_inativacao, inativado_em, inativado_por, cliente_id
         ) values (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11, $12, $13,
           $14, null, null, 'equipe', 'ativo', null,
           null, null, null, $15
         )`,
        [
          fichaId,
          usuarioId,
          corpo.nome,
          corpo.nascimento,
          corpo.cpf.replace(/\D/g, ""),
          corpo.telefone,
          email,
          corpo.logradouro,
          corpo.numero,
          corpo.complemento,
          corpo.bairro,
          corpo.municipio,
          corpo.uf,
          corpo.cns,
          clienteId,
        ],
      );
      fichaSituacao = "ativo";
    } else if (corpo.perfil === "profissional") {
      const derivado = await derivarPapelProfissional(corpo.cbo, deps.pool);
      fichaId = randomUUID();
      await cliente.query(
        `insert into profissional (
           id, usuario_id, cbo, papel, conselho, numero_conselho, uf_conselho,
           unidade, equipe, microarea, cpf, cns, nascimento, sexo, cor, etnia,
           naturalidade, nacionalidade, escolaridade, telefone, cep, logradouro,
           numero, complemento, bairro, municipio, uf, cnes, cnpj,
           tipo_vinculo, carga_horaria, cliente_id
         ) values (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11, $12, $13, $14, $15, $16,
           $17, $18, $19, $20, $21, $22, $23,
           $24, $25, $26, $27, $28, $29,
           $30, $31, $32
         )`,
        [
          fichaId,
          usuarioId,
          corpo.cbo,
          derivado.papel,
          derivado.conselho,
          corpo.numeroConselho,
          corpo.ufConselho,
          corpo.unidade,
          corpo.equipe,
          corpo.microarea,
          corpo.cpf.replace(/\D/g, ""),
          corpo.cns ?? null,
          corpo.nascimento,
          corpo.sexo === "M" ? "masculino" : corpo.sexo === "F" ? "feminino" : "masculino",
          null,
          null,
          null,
          null,
          null,
          corpo.telefone,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          corpo.tipoVinculo,
          null,
          clienteId,
        ],
      );
      fichaSituacao = "ativo";
    }

    await cliente.query(
      `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo)
       values ($1, now(), $2, 'usuario', $3, 'criar', null, null, null)`,
      [randomUUID(), ator.usuarioId, usuarioId],
    );

    await cliente.query("commit");
  } catch (erro) {
    try {
      if (cliente) await cliente.query("rollback");
    } catch {
    }
    const unica = mensagemUnica(nomeRestricao(erro));
    try {
      await deps.autenticacao.apagarUsuario(contaId);
    } catch {
      console.error(`Conta externa órfã: ${contaId}`);
      throw new ErroHttp(502, "Não foi possível criar o login.");
    }
    if (unica) throw new ErroHttp(409, unica);
    throw new ErroHttp(502, "Não foi possível criar o login.");
  } finally {
    if (cliente) cliente.release();
  }

  const clienteNome = clienteId
    ? ((await deps.pool.query<{ nome: string }>("select nome from cliente where id = $1", [clienteId]))
        .rows[0]?.nome ?? null)
    : null;

  return {
    usuario: {
      id: usuarioId,
      nome: corpo.nome,
      email,
      perfil: corpo.perfil,
      situacao: "ativo",
      motivoInativacao: null,
      inativadoEm: null,
      inativadoPor: null,
      clienteId,
      clienteNome,
    },
    ficha: fichaId
      ? {
          id: fichaId,
          nome: corpo.nome,
          email,
          situacao: fichaSituacao ?? "ativo",
        }
      : null,
    senhaTemporaria: senha,
  };
}

function tipoLegadoDoPerfil(perfil: Perfil): "cidadao" | "profissional" | "administrador" | "gestor" {
  switch (perfil) {
    case "paciente":
      return "cidadao";
    case "profissional":
      return "profissional";
    case "admin":
      return "administrador";
    case "gestor":
      return "gestor";
  }
}

export async function listarUsuarios(
  autorizacao: string | undefined,
  deps: DependenciasUsuarios,
  atorRecebido?: AtorGestao,
): Promise<UsuarioLista[]> {
  const ator = atorRecebido ?? (await exigirAdminOuGestor(autorizacao, deps));
  const valores: unknown[] = [];
  const filtros: string[] = [];
  const escopo = escopoDoCliente(ator, "u", valores);
  if (escopo) {
    filtros.push(escopo);
    filtros.push("u.perfil <> 'admin'");
  }
  const where = filtros.length > 0 ? `where ${filtros.join(" and ")}` : "";
  const rows = await deps.pool.query<UsuarioLista>(
    `select u.id, u.nome, u.email, u.perfil, u.situacao,
            u.motivo_inativacao as "motivoInativacao",
            u.inativado_em as "inativadoEm",
            u.inativado_por as "inativadoPor",
            u.cliente_id as "clienteId",
            c.nome as "clienteNome"
     from usuario u
     left join cliente c on c.id = u.cliente_id
     ${where}
     order by u.nome`,
    valores,
  );
  return rows.rows;
}

export async function inativarUsuario(
  id: string,
  motivo: string,
  deps: DependenciasUsuarios,
  autorizacao?: string,
  atorRecebido?: AtorGestao,
): Promise<void> {
  const ator = atorRecebido ?? (await exigirAdminOuGestor(autorizacao, deps));
  const valoresAlvo: unknown[] = [id];
  const escopoAlvo = escopoDoCliente(ator, "u", valoresAlvo);
  const whereAlvo = escopoAlvo ? `u.id = $1 and ${escopoAlvo}` : "u.id = $1";
  const alvo = await deps.pool.query<{ id: string; perfil: Perfil; situacao: string }>(
    `select u.id, u.perfil, u.situacao from usuario u where ${whereAlvo}`,
    valoresAlvo,
  );
  if (alvo.rows.length === 0) {
    throw new ErroHttp(404, "Usuário não encontrado.");
  }
  const alvoRow = alvo.rows[0];

  await verificarPermissaoInativar(
    ator.usuarioId,
    ator.perfil as Perfil,
    alvoRow.id,
    alvoRow.perfil,
    deps.pool,
  );

  const motivoTrim = motivo.trim();
  if (!motivoTrim || motivoTrim.length > 500) {
    throw new ErroHttp(400, "Motivo deve ter entre 1 e 500 caracteres.");
  }
  if (alvoRow.situacao === "bloqueado") {
    throw new ErroHttp(409, "Usuário já está inativo.");
  }

  let cliente: PoolClient | undefined;
  try {
    cliente = await deps.pool.connect();
    await cliente.query("begin");

    const valoresUpd: unknown[] = [motivoTrim, ator.usuarioId, id];
    const escopoUpd = escopoDoCliente(ator, "usuario", valoresUpd);
    const whereUpd = escopoUpd ? `id = $3 and ${escopoUpd}` : "id = $3";
    const upd = await cliente.query(
      `update usuario
       set situacao = 'bloqueado',
           motivo_inativacao = $1,
           inativado_em = now(),
           inativado_por = $2
       where ${whereUpd}`,
      valoresUpd,
    );
    if (upd.rowCount !== 1) {
      throw new ErroHttp(404, "Usuário não encontrado.");
    }

    await cliente.query(
      `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo)
       values ($1, now(), $2, 'usuario', $3, 'inativar', 'situacao', 'ativo', 'bloqueado')`,
      [randomUUID(), ator.usuarioId, id],
    );

    await cliente.query("commit");
  } catch (erro) {
    try {
      if (cliente) await cliente.query("rollback");
    } catch {
    }
    throw erro;
  } finally {
    if (cliente) cliente.release();
  }

  try {
    const { invalidateUserSessions } = await import("../sessao/redis.ts");
    await invalidateUserSessions(id);
  } catch (erro) {
    console.error(`Falha ao invalidar sessões do usuário ${id}:`, erro);
  }
}

async function invalidateUserSessions(usuarioId: string): Promise<void> {
  const { createClient } = await import("redis");
  const url = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
  const client = createClient({ url });
  try {
    await client.connect();
    const key = `usuario:${usuarioId}:sessoes`;
    const sessoes = await client.sMembers(key);
    for (const sessaoId of sessoes) {
      await client.del(`sessao:${sessaoId}`);
    }
    await client.del(key);
  } catch {
  } finally {
    try {
      await client.quit();
    } catch {
    }
  }
}