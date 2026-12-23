import { randomInt, randomUUID } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ErroHttp } from "../auth/erro.ts";
import { type AtorGestao, type Dependencias, exigirGestaoLocal } from "../auth/guard.ts";
import { resolverClienteDoCadastro } from "../clientes/clientes.service.ts";
import { derivarCbo } from "./cbo.ts";

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export type Corpo = {
  nome: string;
  email: string;
  cbo: string;
  numeroConselho: string;
  ufConselho: string;
  unidade: string;
  equipe: string;
  microarea: string;
  cpf: string;
  cns: string;
  nascimento: string;
  sexo: string;
  cor: string;
  etnia: string;
  naturalidade: string;
  nacionalidade: string;
  escolaridade: string;
  telefone: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  municipio: string;
  uf: string;
  cnes: string;
  cnpj: string;
  tipoVinculo: string;
  cargaHoraria: number | null;
  clienteId?: string;
};

function nuloSeVazio(valor: string): string | null {
  return valor === "" ? null : valor;
}

function mensagemUnica(restricaoNome: string | undefined): string | undefined {
  if (restricaoNome === "profissional_cpf_key") return "CPF já cadastrado.";
  if (restricaoNome === "profissional_cns_key") return "CNS já cadastrado.";
  if (restricaoNome === "profissional_conselho_uf_conselho_numero_conselho_key") {
    return "Número de conselho já cadastrado.";
  }
  return undefined;
}

export function fichaDeCorpo(
  id: string,
  corpo: Corpo,
  derivado: { papel: string; conselho: string },
  email: string,
  situacao: string,
  temFoto = false,
  clienteId = "",
  clienteNome = "",
) {
  return {
    id,
    temFoto,
    clienteId,
    clienteNome,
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
    situacao,
    cpf: corpo.cpf,
    cns: corpo.cns,
    nascimento: corpo.nascimento,
    sexo: corpo.sexo,
    cor: corpo.cor,
    etnia: corpo.etnia,
    naturalidade: corpo.naturalidade,
    nacionalidade: corpo.nacionalidade,
    escolaridade: corpo.escolaridade,
    telefone: corpo.telefone,
    cep: corpo.cep,
    logradouro: corpo.logradouro,
    numero: corpo.numero,
    complemento: corpo.complemento,
    bairro: corpo.bairro,
    municipio: corpo.municipio,
    uf: corpo.uf,
    cnes: nuloSeVazio(corpo.cnes),
    cnpj: nuloSeVazio(corpo.cnpj),
    tipoVinculo: corpo.tipoVinculo,
    cargaHoraria: corpo.cargaHoraria,
  };
}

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
) as (especificador: string) => Promise<{
  corpoProfissional: EsquemaCorpo;
  corpoProfissionalCriacao: EsquemaCorpo;
}>;

export function carregarCorpoProfissional(diretorio: string): Promise<EsquemaCorpo> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/profissional.ts");
  return importarModulo(pathToFileURL(arquivo).href).then(
    (modulo) => modulo.corpoProfissional,
  );
}

export function carregarCorpoProfissionalCriacao(diretorio: string): Promise<EsquemaCorpo> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/profissional.ts");
  return importarModulo(pathToFileURL(arquivo).href).then(
    (modulo) => modulo.corpoProfissionalCriacao,
  );
}

export async function criarProfissional(
  pedido: { autorizacao?: string; ator?: AtorGestao; corpo: unknown },
  deps: Dependencias,
  esquema: EsquemaCorpo,
) {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps));
  const lido = esquema.safeParse(pedido.corpo);
  if (!lido.success) {
    throw new ErroHttp(400, lido.error.issues[0]?.message ?? "Preencha Nome.");
  }
  const corpo = lido.data;
  const clienteId = await resolverClienteDoCadastro(
    deps.pool,
    ator,
    corpo.clienteId,
  );
  const derivado = derivarCbo(corpo.cbo);
  if (!derivado) {
    throw new ErroHttp(400, "CBO fora do catálogo.");
  }

  const email = corpo.email.toLowerCase();
  const repetido = await deps.pool.query<{ tipo: string }>(
    "select tipo from usuario where lower(email) = $1",
    [email],
  );
  if (repetido.rows[0]) {
    throw new ErroHttp(409, `E-mail já cadastrado como ${repetido.rows[0].tipo}.`);
  }
  if (corpo.numeroConselho !== "") {
    const conselhoRepetido = await deps.pool.query(
      `select id from profissional
       where conselho = $1 and uf_conselho = $2 and numero_conselho = $3`,
      [derivado.conselho, corpo.ufConselho, corpo.numeroConselho],
    );
    if ((conselhoRepetido.rowCount ?? 0) > 0) {
      throw new ErroHttp(409, "Número de conselho já cadastrado.");
    }
  }
  const cpfRepetido = await deps.pool.query("select id from profissional where cpf = $1", [corpo.cpf]);
  if ((cpfRepetido.rowCount ?? 0) > 0) throw new ErroHttp(409, "CPF já cadastrado.");
  if (corpo.cns !== "") {
    const cnsRepetido = await deps.pool.query("select id from profissional where cns = $1", [corpo.cns]);
    if ((cnsRepetido.rowCount ?? 0) > 0) throw new ErroHttp(409, "CNS já cadastrado.");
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
    if (erro instanceof ErroHttp) {
      if (erro.status === 409) {
        console.error("Conta externa sem usuário local. /profissionais");
      }
      throw erro;
    }
    throw new ErroHttp(502, "Não foi possível criar o login.");
  }

  const usuarioId = randomUUID();
  const profissionalId = randomUUID();
  const cliente = await deps.pool.connect();
  try {
    await cliente.query("begin");
    await cliente.query(
      `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       values ($1, $2, $3, $4, 'profissional', 'convite_pendente', 'profissional', $5)`,
      [usuarioId, loginId, email, corpo.nome, clienteId],
    );
    await cliente.query(
      `insert into profissional (
         id, usuario_id, cbo, papel, conselho, numero_conselho, uf_conselho, unidade, equipe, microarea,
         cpf, cns, nascimento, sexo, cor, etnia, naturalidade, nacionalidade, escolaridade,
         telefone, cep, logradouro, numero, complemento, bairro, municipio, uf,
         cnes, cnpj, tipo_vinculo, carga_horaria, cliente_id
       ) values (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
         $11, $12, $13, $14, $15, $16, $17, $18, $19,
         $20, $21, $22, $23, $24, $25, $26, $27,
         $28, $29, $30, $31, $32
       )`,
      [
        profissionalId,
        usuarioId,
        corpo.cbo,
        derivado.papel,
        derivado.conselho,
        corpo.numeroConselho,
        corpo.ufConselho,
        corpo.unidade,
        corpo.equipe,
        corpo.microarea,
        corpo.cpf,
        nuloSeVazio(corpo.cns),
        corpo.nascimento,
        corpo.sexo,
        nuloSeVazio(corpo.cor),
        corpo.etnia,
        corpo.naturalidade,
        corpo.nacionalidade,
        nuloSeVazio(corpo.escolaridade),
        corpo.telefone,
        nuloSeVazio(corpo.cep),
        corpo.logradouro,
        corpo.numero,
        corpo.complemento,
        corpo.bairro,
        corpo.municipio,
        nuloSeVazio(corpo.uf),
        nuloSeVazio(corpo.cnes),
        nuloSeVazio(corpo.cnpj),
        nuloSeVazio(corpo.tipoVinculo),
        corpo.cargaHoraria,
        clienteId,
      ],
    );
    await cliente.query("commit");
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // a transação já foi desfeita ou nem chegou a abrir
    }
    const unica = mensagemUnica(nomeRestricao(erro));
    try {
      await deps.portas.apagarUsuario(loginId);
    } catch {
      console.error(`Conta externa órfã: ${loginId}`);
      throw new ErroHttp(502, "Não foi possível criar o login.");
    }
    if (unica) throw new ErroHttp(409, unica);
    throw new ErroHttp(502, "Não foi possível criar o login.");
  } finally {
    cliente.release();
  }

  await deps.pool.query(
    `insert into auditoria (
       id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
     ) values ($1, now(), $2, 'profissional', $3, 'criar', null, null, null)`,
    [randomUUID(), ator.usuarioId, profissionalId],
  );

  const clienteNome =
    (await deps.pool.query<{ nome: string }>("select nome from cliente where id = $1", [clienteId]))
      .rows[0]?.nome ?? "";

  return {
    ...fichaDeCorpo(
      profissionalId,
      corpo,
      derivado,
      email,
      "convite_pendente",
      false,
      clienteId,
      clienteNome,
    ),
    senhaTemporaria: senha,
  };
}

function nomeRestricao(erro: unknown): string | undefined {
  if (typeof erro !== "object" || erro === null || !("code" in erro)) return undefined;
  if ((erro as { code?: string }).code !== "23505") return undefined;
  return (erro as { constraint?: string }).constraint;
}
