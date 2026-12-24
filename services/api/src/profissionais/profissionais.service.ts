import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import {
  type AtorGestao,
  type Dependencias,
  escopoDoCliente,
  exigirGestaoLocal,
  recusarClienteIdNaAlteracao,
} from "../auth/guard.ts";
import { derivarCbo } from "./cbo.ts";
import { fichaDeCorpo, senhaTemporaria, type Corpo, type EsquemaCorpo } from "./criar.ts";

export type Resumo = {
  id: string;
  nome: string;
  email: string;
  cbo: string;
  papel: string;
  conselho: string;
  numeroConselho: string;
  ufConselho: string;
  unidade: string;
  equipe: string;
  microarea: string;
  situacao: string;
  temFoto: boolean;
  clienteId: string;
  clienteNome: string;
};

export type Ficha = Resumo & {
  cpf: string | null;
  cns: string | null;
  nascimento: string | null;
  sexo: string | null;
  cor: string | null;
  etnia: string | null;
  naturalidade: string | null;
  nacionalidade: string | null;
  escolaridade: string | null;
  telefone: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  municipio: string | null;
  uf: string | null;
  cnes: string | null;
  cnpj: string | null;
  tipoVinculo: string | null;
  cargaHoraria: number | null;
};

type Linha = {
  id: string;
  nome: string;
  email: string;
  cbo: string;
  papel: string;
  conselho: string;
  numero_conselho: string;
  uf_conselho: string;
  unidade: string;
  equipe: string;
  microarea: string;
  situacao: string;
  usuario_id: string;
  conta_id: string;
  cpf: string | null;
  cns: string | null;
  nascimento: string | null;
  sexo: string | null;
  cor: string | null;
  etnia: string | null;
  naturalidade: string | null;
  nacionalidade: string | null;
  escolaridade: string | null;
  telefone: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  municipio: string | null;
  uf: string | null;
  cnes: string | null;
  cnpj: string | null;
  tipo_vinculo: string | null;
  carga_horaria: number | null;
  tem_foto?: boolean;
  cliente_id: string;
  cliente_nome: string;
};

type Mudanca = { campo: string; anterior: string | null; novo: string | null };

const RESUMO = `
  select p.id, u.nome, u.email, p.cbo, p.papel, p.conselho, p.numero_conselho,
         p.uf_conselho, p.unidade, p.equipe, p.microarea, u.situacao,
         p.foto_chave is not null as tem_foto,
         p.cliente_id, c.nome as cliente_nome
  from profissional p
  join usuario u on u.id = p.usuario_id
  join cliente c on c.id = p.cliente_id
`;

const FICHA = `
  select p.id, u.nome, u.email, p.cbo, p.papel, p.conselho, p.numero_conselho,
         p.uf_conselho, p.unidade, p.equipe, p.microarea, u.situacao,
         u.id as usuario_id, u.conta_id,
         p.cpf, p.cns, to_char(p.nascimento, 'YYYY-MM-DD') as nascimento,
         p.sexo, p.cor, p.etnia, p.naturalidade, p.nacionalidade, p.escolaridade,
         p.telefone, p.cep, p.logradouro, p.numero, p.complemento, p.bairro, p.municipio, p.uf,
         p.cnes, p.cnpj, p.tipo_vinculo, p.carga_horaria,
         p.foto_chave is not null as tem_foto,
         p.cliente_id, c.nome as cliente_nome
  from profissional p
  join usuario u on u.id = p.usuario_id
  join cliente c on c.id = p.cliente_id
`;

export async function listarProfissionais(
  autorizacao: string | undefined,
  deps: Dependencias,
  busca?: unknown,
  atorRecebido?: AtorGestao,
): Promise<Resumo[]> {
  const ator = atorRecebido ?? (await exigirGestaoLocal(autorizacao, deps));
  if (busca !== undefined && typeof busca !== "string") {
    throw new ErroHttp(400, "Busca inválida.");
  }
  const texto = (busca ?? "").normalize("NFC").trim();
  if (texto.length > 200) {
    throw new ErroHttp(400, "Busca aceita no máximo 200 caracteres.");
  }
  if (texto === "") {
    const valores: unknown[] = [];
    const escopo = escopoDoCliente(ator, "p", valores);
    const where = escopo ? `where ${escopo}` : "";
    const linhas = await deps.pool.query<Linha>(`${RESUMO} ${where} order by u.nome, p.id`, valores);
    return linhas.rows.map(resumoDe);
  }
  const digitos = texto.replace(/[.\- ]/g, "");
  if (/^\d{3,}$/.test(digitos)) {
    const valores: unknown[] = [digitos];
    const escopo = escopoDoCliente(ator, "p", valores);
    const where = escopo
      ? `(p.cpf like '%' || $1 || '%') and ${escopo}`
      : `p.cpf like '%' || $1 || '%'`;
    const linhas = await deps.pool.query<Linha>(
      `${RESUMO} where ${where} order by u.nome, p.id`,
      valores,
    );
    return linhas.rows.map(resumoDe);
  }
  const trecho = texto.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
  const dobra = (coluna: string) =>
    `translate(lower(normalize(${coluna}, NFC)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')` +
    ` like '%' || translate(lower(normalize($1, NFC)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') || '%' escape '\\'`;
  const valores: unknown[] = [trecho];
  const escopo = escopoDoCliente(ator, "p", valores);
  const filtroTexto = `(${dobra("u.nome")} or ${dobra("p.unidade")} or ${dobra("p.papel")})`;
  const where = escopo ? `${filtroTexto} and ${escopo}` : filtroTexto;
  const linhas = await deps.pool.query<Linha>(
    `${RESUMO} where ${where} order by u.nome, p.id`,
    valores,
  );
  return linhas.rows.map(resumoDe);
}

export async function obterProfissional(
  autorizacao: string | undefined,
  id: string,
  deps: Dependencias,
  atorRecebido?: AtorGestao,
): Promise<Ficha> {
  const ator = atorRecebido ?? (await exigirGestaoLocal(autorizacao, deps));
  const valores: unknown[] = [id];
  const escopo = escopoDoCliente(ator, "p", valores);
  const where = escopo ? `p.id = $1 and ${escopo}` : "p.id = $1";
  const linhas = await deps.pool.query<Linha>(`${FICHA} where ${where}`, valores);
  const linha = linhas.rows[0];
  if (!linha) throw new ErroHttp(404, "Profissional não encontrado.");
  return fichaDe(linha);
}

export async function atualizarProfissional(
  pedido: { autorizacao?: string; ator?: AtorGestao; id: string; corpo: unknown },
  deps: Dependencias,
  esquema: EsquemaCorpo,
): Promise<Ficha> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps));
  recusarClienteIdNaAlteracao(pedido.corpo);
  const lido = esquema.safeParse(pedido.corpo);
  if (!lido.success) {
    throw new ErroHttp(400, lido.error.issues[0]?.message ?? "Preencha Nome.");
  }
  const corpo = lido.data;
  const derivado = derivarCbo(corpo.cbo);
  if (!derivado) throw new ErroHttp(400, "CBO fora do catálogo.");
  const email = corpo.email.toLowerCase();

  const cliente = await deps.pool.connect();
  let ficha: Ficha | undefined;
  let mudancas: Mudanca[] = [];
  try {
    await cliente.query("begin");
    const valoresAtual: unknown[] = [pedido.id];
    const escopoAtual = escopoDoCliente(ator, "p", valoresAtual);
    const whereAtual = escopoAtual ? `p.id = $1 and ${escopoAtual}` : "p.id = $1";
    const atual = await cliente.query<Linha>(`${FICHA} where ${whereAtual} for update of p, u`, valoresAtual);
    const linha = atual.rows[0];
    if (!linha) throw new ErroHttp(404, "Profissional não encontrado.");

    const repetido = await cliente.query<{ tipo: string }>(
      "select tipo from usuario where lower(email) = $1 and id <> $2",
      [email, linha.usuario_id],
    );
    if (repetido.rows[0]) {
      throw new ErroHttp(409, `E-mail já cadastrado como ${repetido.rows[0].tipo}.`);
    }
    if (corpo.numeroConselho !== "") {
      const conselho = await cliente.query(
        `select id from profissional
         where conselho = $1 and uf_conselho = $2 and numero_conselho = $3 and id <> $4`,
        [derivado.conselho, corpo.ufConselho, corpo.numeroConselho, pedido.id],
      );
      if ((conselho.rowCount ?? 0) > 0) {
        throw new ErroHttp(409, "Número de conselho já cadastrado.");
      }
    }
    const cpfRepetido = await cliente.query(
      "select id from profissional where cpf = $1 and id <> $2",
      [corpo.cpf, pedido.id],
    );
    if ((cpfRepetido.rowCount ?? 0) > 0) throw new ErroHttp(409, "CPF já cadastrado.");
    if (corpo.cns !== "") {
      const cnsRepetido = await cliente.query(
        "select id from profissional where cns = $1 and id <> $2",
        [corpo.cns, pedido.id],
      );
      if ((cnsRepetido.rowCount ?? 0) > 0) throw new ErroHttp(409, "CNS já cadastrado.");
    }

    const valoresUsrUpd: unknown[] = [corpo.nome, email, linha.usuario_id];
    const escopoUsrUpd = escopoDoCliente(ator, "usuario", valoresUsrUpd);
    const whereUsrUpd = escopoUsrUpd ? `id = $3 and ${escopoUsrUpd}` : "id = $3";
    const updUsr = await cliente.query(
      `update usuario set nome = $1, email = $2 where ${whereUsrUpd}`,
      valoresUsrUpd,
    );
    if (updUsr.rowCount !== 1) throw new ErroHttp(404, "Profissional não encontrado.");

    const valoresProfUpd: unknown[] = [
      corpo.cbo,
      derivado.papel,
      derivado.conselho,
      corpo.numeroConselho,
      corpo.ufConselho,
      corpo.unidade,
      corpo.equipe,
      corpo.microarea,
      corpo.cpf,
      corpo.cns === "" ? null : corpo.cns,
      corpo.nascimento,
      corpo.sexo,
      corpo.cor === "" ? null : corpo.cor,
      corpo.etnia,
      corpo.naturalidade,
      corpo.nacionalidade,
      corpo.escolaridade === "" ? null : corpo.escolaridade,
      corpo.telefone,
      corpo.cep === "" ? null : corpo.cep,
      corpo.logradouro,
      corpo.numero,
      corpo.complemento,
      corpo.bairro,
      corpo.municipio,
      corpo.uf === "" ? null : corpo.uf,
      corpo.cnes === "" ? null : corpo.cnes,
      corpo.cnpj === "" ? null : corpo.cnpj,
      corpo.tipoVinculo === "" ? null : corpo.tipoVinculo,
      corpo.cargaHoraria,
      pedido.id,
    ];
    const escopoProfUpd = escopoDoCliente(ator, "profissional", valoresProfUpd);
    const whereProfUpd = escopoProfUpd ? `id = $30 and ${escopoProfUpd}` : "id = $30";
    const updProf = await cliente.query(
      `update profissional
       set cbo = $1, papel = $2, conselho = $3, numero_conselho = $4, uf_conselho = $5,
           unidade = $6, equipe = $7, microarea = $8,
           cpf = $9, cns = $10, nascimento = $11, sexo = $12, cor = $13, etnia = $14,
           naturalidade = $15, nacionalidade = $16, escolaridade = $17, telefone = $18,
           cep = $19, logradouro = $20, numero = $21, complemento = $22, bairro = $23,
           municipio = $24, uf = $25, cnes = $26, cnpj = $27, tipo_vinculo = $28, carga_horaria = $29
       where ${whereProfUpd}`,
      valoresProfUpd,
    );
    if (updProf.rowCount !== 1) throw new ErroHttp(404, "Profissional não encontrado.");

    try {
      await deps.portas.atualizarLogin({
        id: linha.conta_id,
        email,
        username: email,
        papelAnterior: linha.papel,
        papelNovo: derivado.papel,
      });
    } catch (erro) {
      if (erro instanceof ErroHttp) throw erro;
      throw new ErroHttp(502, "Não foi possível atualizar o login.");
    }

    await cliente.query("commit");
    mudancas = diferencas(linha, corpo, derivado, email);
    ficha = fichaDeCorpo(
      linha.id,
      corpo,
      derivado,
      email,
      linha.situacao,
      linha.tem_foto === true,
      linha.cliente_id,
      linha.cliente_nome,
    );
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // a transação já foi desfeita ou nem chegou a abrir
    }
    if (erro instanceof ErroHttp) throw erro;
    if (restricao(erro) === "usuario_email_key") {
      const tipo = await deps.pool.query<{ tipo: string }>(
        "select tipo from usuario where lower(email) = $1",
        [email],
      );
      throw new ErroHttp(409, `E-mail já cadastrado como ${tipo.rows[0]?.tipo ?? "profissional"}.`);
    }
    const unica = mensagemDaRestricao(restricao(erro));
    if (unica) throw new ErroHttp(409, unica);
    throw erro;
  } finally {
    cliente.release();
  }

  for (const mudanca of mudancas) {
    await gravarAuditoria(deps.pool, ator.usuarioId, pedido.id, mudanca.campo, mudanca.anterior, mudanca.novo);
  }
  return ficha;
}

export async function emitirSenhaTemporaria(
  pedido: { autorizacao?: string; ator?: AtorGestao; id: string },
  deps: Dependencias,
): Promise<{ senhaTemporaria: string }> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps));
  const cliente = await deps.pool.connect();
  try {
    await cliente.query("begin");
    const valores: unknown[] = [pedido.id];
    const escopo = escopoDoCliente(ator, "p", valores);
    const where = escopo ? `p.id = $1 and ${escopo}` : "p.id = $1";
    // Sem a trava, salvar a ficha ao mesmo tempo regravaria a conta com a senha anterior.
    const linhas = await cliente.query<Linha>(`${FICHA} where ${where} for update of p, u`, valores);
    const linha = linhas.rows[0];
    if (!linha) throw new ErroHttp(404, "Profissional não encontrado.");
    if (linha.situacao !== "convite_pendente") {
      throw new ErroHttp(409, "A senha já foi definida.");
    }
    const senha = senhaTemporaria();
    try {
      await deps.portas.definirSenhaTemporaria(linha.conta_id, senha);
    } catch (erro) {
      if (erro instanceof ErroHttp) throw erro;
      throw new ErroHttp(502, "Não foi possível atualizar o login.");
    }
    await gravarAuditoria(cliente, ator.usuarioId, linha.id, "senha_temporaria", null, null);
    await cliente.query("commit");
    return { senhaTemporaria: senha };
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // a transação já foi desfeita ou nem chegou a abrir
    }
    throw erro;
  } finally {
    cliente.release();
  }
}

function resumoDe(linha: Linha): Resumo {
  return {
    id: linha.id,
    nome: linha.nome,
    email: linha.email,
    cbo: linha.cbo,
    papel: linha.papel,
    conselho: linha.conselho,
    numeroConselho: linha.numero_conselho,
    ufConselho: linha.uf_conselho,
    unidade: linha.unidade,
    equipe: linha.equipe,
    microarea: linha.microarea,
    situacao: linha.situacao,
    temFoto: linha.tem_foto === true,
    clienteId: linha.cliente_id,
    clienteNome: linha.cliente_nome,
  };
}

function fichaDe(linha: Linha): Ficha {
  return {
    ...resumoDe(linha),
    cpf: linha.cpf,
    cns: linha.cns,
    nascimento: linha.nascimento,
    sexo: linha.sexo,
    cor: linha.cor,
    etnia: linha.etnia,
    naturalidade: linha.naturalidade,
    nacionalidade: linha.nacionalidade,
    escolaridade: linha.escolaridade,
    telefone: linha.telefone,
    cep: linha.cep,
    logradouro: linha.logradouro,
    numero: linha.numero,
    complemento: linha.complemento,
    bairro: linha.bairro,
    municipio: linha.municipio,
    uf: linha.uf,
    cnes: linha.cnes,
    cnpj: linha.cnpj,
    tipoVinculo: linha.tipo_vinculo,
    cargaHoraria: linha.carga_horaria,
  };
}

function diferencas(linha: Linha, corpo: Corpo, derivado: { papel: string; conselho: string }, email: string): Mudanca[] {
  const cargaAnterior = linha.carga_horaria === null ? null : String(linha.carga_horaria);
  const pares: [string, string | null, string | null][] = [
    ["nome", linha.nome, corpo.nome],
    ["email", linha.email, email],
    ["cbo", linha.cbo, corpo.cbo],
    ["papel", linha.papel, derivado.papel],
    ["conselho", linha.conselho, derivado.conselho],
    ["numeroConselho", linha.numero_conselho, corpo.numeroConselho],
    ["ufConselho", linha.uf_conselho, corpo.ufConselho],
    ["unidade", linha.unidade, corpo.unidade],
    ["equipe", linha.equipe, corpo.equipe],
    ["microarea", linha.microarea, corpo.microarea],
    ["nascimento", linha.nascimento, corpo.nascimento],
    ["sexo", linha.sexo, corpo.sexo],
    ["cor", linha.cor, corpo.cor === "" ? null : corpo.cor],
    ["etnia", linha.etnia, corpo.etnia],
    ["naturalidade", linha.naturalidade, corpo.naturalidade],
    ["nacionalidade", linha.nacionalidade, corpo.nacionalidade],
    ["escolaridade", linha.escolaridade, corpo.escolaridade === "" ? null : corpo.escolaridade],
    ["telefone", linha.telefone, corpo.telefone],
    ["cep", linha.cep, corpo.cep === "" ? null : corpo.cep],
    ["logradouro", linha.logradouro, corpo.logradouro],
    ["numero", linha.numero, corpo.numero],
    ["complemento", linha.complemento, corpo.complemento],
    ["bairro", linha.bairro, corpo.bairro],
    ["municipio", linha.municipio, corpo.municipio],
    ["uf", linha.uf, corpo.uf === "" ? null : corpo.uf],
    ["cnes", linha.cnes, corpo.cnes === "" ? null : corpo.cnes],
    ["cnpj", linha.cnpj, corpo.cnpj === "" ? null : corpo.cnpj],
    ["tipoVinculo", linha.tipo_vinculo, corpo.tipoVinculo === "" ? null : corpo.tipoVinculo],
    ["cargaHoraria", cargaAnterior, corpo.cargaHoraria === null ? null : String(corpo.cargaHoraria)],
  ];
  return pares.flatMap(([campo, anterior, novo]) => (anterior === novo ? [] : [{ campo, anterior, novo }]));
}

function mensagemDaRestricao(nome: string | undefined): string | undefined {
  if (nome === "profissional_cpf_key") return "CPF já cadastrado.";
  if (nome === "profissional_cns_key") return "CNS já cadastrado.";
  if (nome === "profissional_conselho_uf_conselho_numero_conselho_key") return "Número de conselho já cadastrado.";
  return undefined;
}

export async function gravarAuditoria(
  pool: Pool | PoolClient,
  autorId: string,
  fichaId: string,
  campo: string,
  anterior: string | null,
  novo: string | null,
) {
  await pool.query(
    `insert into auditoria (
       id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
     ) values ($1, now(), $2, 'profissional', $3, 'editar', $4, $5, $6)`,
    [randomUUID(), autorId, fichaId, campo, anterior, novo],
  );
}

function restricao(erro: unknown): string | undefined {
  if (typeof erro !== "object" || erro === null || !("code" in erro)) return undefined;
  if ((erro as { code?: string }).code !== "23505") return undefined;
  return (erro as { constraint?: string }).constraint;
}
