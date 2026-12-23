import { randomUUID } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Logger } from "@nestjs/common";
import type { PoolClient } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import {
  type AtorGestao,
  type Dependencias,
  escopoDoCliente,
  exigirGestaoLocal,
  recusarClienteIdNaAlteracao,
} from "../auth/guard.ts";
import { resolverClienteDoCadastro } from "../clientes/clientes.service.ts";
import type { PortasArquivo } from "./unidade.arquivos.ts";

const SEM_PERMISSAO = "Sem permissão para cadastrar unidade.";

export type ArquivoRecebido = { buffer: Buffer };

export type EsquemaCorpoUnidade = {
  safeParse(
    valor: unknown,
  ):
    | { success: true; data: { nome: string; endereco: string; telefone: string; email: string; horarioDeFuncionamento: string; responsavel: string | null; removerFoto: "true" | null; clienteId?: string } }
    | { success: false; error: { issues: { message?: string }[] } };
};

export type DependenciasUnidade = Dependencias & { arquivos: PortasArquivo };

export type Unidade = {
  id: string;
  nome: string;
  endereco: string;
  telefone: string;
  email: string;
  horarioDeFuncionamento: string;
  responsavel: string | null;
  fotoChave: string | null;
  clienteId: string;
  clienteNome: string;
  criadoEm: string;
};

const importarModulo = new Function(
  "especificador",
  "return import(especificador)",
) as (especificador: string) => Promise<{
  corpoUnidade: EsquemaCorpoUnidade;
  corpoUnidadeCriacao: EsquemaCorpoUnidade;
}>;

export function carregarCorpoUnidade(diretorio: string): Promise<EsquemaCorpoUnidade> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/unidade.ts");
  return importarModulo(pathToFileURL(arquivo).href).then(
    (modulo) => modulo.corpoUnidade,
  );
}

export function carregarCorpoUnidadeCriacao(diretorio: string): Promise<EsquemaCorpoUnidade> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/unidade.ts");
  return importarModulo(pathToFileURL(arquivo).href).then(
    (modulo) => modulo.corpoUnidadeCriacao,
  );
}

function resumirErro(erro: unknown): string {
  const falha = erro as { name?: string; message?: string } | null | undefined;
  return `${falha?.name ?? "Error"}: ${falha?.message ?? "sem detalhe"}`;
}

function tipoDaImagem(bytes: Buffer): { tipo: string; ext: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { tipo: "image/jpeg", ext: "jpg" };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { tipo: "image/png", ext: "png" };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { tipo: "image/webp", ext: "webp" };
  }
  return null;
}

export async function listarUnidades(
  autorizacao: string | undefined,
  deps: DependenciasUnidade,
  busca?: unknown,
  atorRecebido?: AtorGestao,
): Promise<Unidade[]> {
  const ator = atorRecebido ?? (await exigirGestaoLocal(autorizacao, deps, SEM_PERMISSAO));
  if (busca !== undefined && typeof busca !== "string") {
    throw new ErroHttp(400, "Busca inválida.");
  }
  const texto = (busca ?? "").normalize("NFC").trim();
  if (texto.length > 200) {
    throw new ErroHttp(400, "Busca aceita no máximo 200 caracteres.");
  }
  if (texto === "") {
    const valores: unknown[] = [];
    const escopo = escopoDoCliente(ator, "u", valores);
    const where = escopo ? `where ${escopo}` : "";
    const linhas = await deps.pool.query<Unidade>(
      `select
         u.id,
         u.nome,
         u.endereco,
         u.telefone,
         u.email,
         u.horario_de_funcionamento as "horarioDeFuncionamento",
         u.responsavel,
         u.foto_chave as "fotoChave",
         u.cliente_id as "clienteId",
         c.nome as "clienteNome",
         to_char(u.criado_em, 'YYYY-MM-DD"T"HH24:MI:SS."Z"') as "criadoEm"
       from unidade u
       join cliente c on c.id = u.cliente_id
       ${where}
       order by u.nome, u.id`,
      valores,
    );
    return linhas.rows;
  }
  const trecho = texto.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
  const dobra = (coluna: string) =>
    `translate(lower(normalize(${coluna}, NFC)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')` +
    ` like '%' || translate(lower(normalize($1, NFC)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') || '%' escape '\\'`;
  const valores: unknown[] = [trecho];
  const escopo = escopoDoCliente(ator, "u", valores);
  const where = escopo ? `(${dobra("u.nome")}) and ${escopo}` : dobra("u.nome");
  const linhas = await deps.pool.query<Unidade>(
    `select
       u.id,
       u.nome,
       u.endereco,
       u.telefone,
       u.email,
       u.horario_de_funcionamento as "horarioDeFuncionamento",
       u.responsavel,
       u.foto_chave as "fotoChave",
       u.cliente_id as "clienteId",
       c.nome as "clienteNome",
       to_char(u.criado_em, 'YYYY-MM-DD"T"HH24:MI:SS."Z"') as "criadoEm"
     from unidade u
     join cliente c on c.id = u.cliente_id
     where ${where}
     order by u.nome, u.id`,
    valores,
  );
  return linhas.rows;
}

export async function obterUnidade(
  autorizacao: string | undefined,
  id: string,
  deps: DependenciasUnidade,
  atorRecebido?: AtorGestao,
): Promise<Unidade> {
  const ator = atorRecebido ?? (await exigirGestaoLocal(autorizacao, deps, SEM_PERMISSAO));
  const valores: unknown[] = [id];
  const escopo = escopoDoCliente(ator, "u", valores);
  const where = escopo ? `u.id = $1 and ${escopo}` : "u.id = $1";
  const linhas = await deps.pool.query<Unidade>(
    `select
       u.id,
       u.nome,
       u.endereco,
       u.telefone,
       u.email,
       u.horario_de_funcionamento as "horarioDeFuncionamento",
       u.responsavel,
       u.foto_chave as "fotoChave",
       u.cliente_id as "clienteId",
       c.nome as "clienteNome",
       to_char(u.criado_em, 'YYYY-MM-DD"T"HH24:MI:SS."Z"') as "criadoEm"
     from unidade u
     join cliente c on c.id = u.cliente_id
     where ${where}`,
    valores,
  );
  const linha = linhas.rows[0];
  if (!linha) throw new ErroHttp(404, "Unidade não encontrada.");
  return linha;
}

export async function obterFotoUnidade(
  autorizacao: string | undefined,
  id: string,
  deps: DependenciasUnidade,
  atorRecebido?: AtorGestao,
): Promise<{ bytes: Buffer; tipo: string }> {
  const ator = atorRecebido ?? (await exigirGestaoLocal(autorizacao, deps, SEM_PERMISSAO));
  const valores: unknown[] = [id];
  const escopo = escopoDoCliente(ator, "u", valores);
  const where = escopo ? `u.id = $1 and ${escopo}` : "u.id = $1";
  const linhas = await deps.pool.query<{ foto_chave: string | null }>(
    `select u.foto_chave from unidade u where ${where}`,
    valores,
  );
  const linha = linhas.rows[0];
  if (!linha || !linha.foto_chave) {
    throw new ErroHttp(404, "Foto não encontrada.");
  }
  const arquivo = await deps.arquivos.obter({ chave: linha.foto_chave });
  if (!arquivo) {
    throw new ErroHttp(404, "Foto não encontrada.");
  }
  return arquivo;
}

export async function criarUnidade(
  pedido: { autorizacao?: string; ator?: AtorGestao; corpo: unknown; imagem?: ArquivoRecebido },
  deps: DependenciasUnidade,
  esquema: EsquemaCorpoUnidade,
): Promise<Unidade> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps, SEM_PERMISSAO));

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

  const repetido = await deps.pool.query<{ id: string }>(
    "select id from unidade where email = $1",
    [corpo.email],
  );
  if ((repetido.rowCount ?? 0) > 0) {
    throw new ErroHttp(409, "E-mail já cadastrado.");
  }

  let arquivo: { bytes: Buffer; tipo: string; ext: string } | null = null;
  if (pedido.imagem) {
    const bytes = pedido.imagem.buffer;
    if (bytes.length < 1 || bytes.length > 5_000_000) {
      throw new ErroHttp(400, "A imagem aceita no máximo 5 MB.");
    }
    const detectado = tipoDaImagem(bytes);
    if (!detectado) {
      throw new ErroHttp(400, "A imagem tem que ser JPEG, PNG ou WebP.");
    }
    arquivo = { bytes, ...detectado };
  }

  const id = randomUUID();
  let chave: string | null = null;
  if (arquivo) {
    const destino = `unidade/${id}/${randomUUID()}.${arquivo.ext}`;
    try {
      await deps.arquivos.guardar({
        chave: destino,
        bytes: arquivo.bytes,
        tipo: arquivo.tipo,
      });
    } catch (erro) {
      Logger.error(`unidade ${id}: falha ao guardar imagem: ${resumirErro(erro)}`);
      try {
        await deps.arquivos.apagar({ chave: destino });
      } catch (erroApagar) {
        Logger.error(
          `unidade ${id}: falha ao apagar imagem após erro no guardar ${destino}: ${resumirErro(erroApagar)}`,
        );
      }
      throw new ErroHttp(503, "Não foi possível guardar a imagem.");
    }
    chave = destino;
  }

  let cliente: PoolClient | null = null;
  let commitTentado = false;
  try {
    cliente = await deps.pool.connect();
    await cliente.query("begin");
    await cliente.query(
      `insert into unidade (
         id, nome, endereco, telefone, email, horario_de_funcionamento, responsavel, foto_chave, cliente_id
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        id,
        corpo.nome,
        corpo.endereco,
        corpo.telefone,
        corpo.email,
        corpo.horarioDeFuncionamento,
        corpo.responsavel,
        chave,
        clienteId,
      ],
    );
    await cliente.query(
      `insert into auditoria (
         id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
       ) values ($1, now(), $2, 'unidade', $3, 'criar', null, null, null)`,
      [randomUUID(), ator.usuarioId, id],
    );
    commitTentado = true;
    await cliente.query("commit");
  } catch (erro) {
    Logger.error(`unidade ${id}: falha ao cadastrar: ${resumirErro(erro)}`);
    if (cliente !== null) {
      try {
        await cliente.query("rollback");
      } catch {
        // a transação já foi desfeita ou nem chegou a abrir
      }
      cliente.release();
      cliente = null;
    }
    if (commitTentado) {
      let existente: Unidade | null = null;
      let consultaFalhou = false;
      try {
        const resultado = await deps.pool.query<Unidade>(
          `select
             u.id,
             u.nome,
             u.endereco,
             u.telefone,
             u.email,
             u.horario_de_funcionamento as "horarioDeFuncionamento",
             u.responsavel,
             u.foto_chave as "fotoChave",
             u.cliente_id as "clienteId",
             c.nome as "clienteNome",
             to_char(u.criado_em, 'YYYY-MM-DD"T"HH24:MI:SS."Z"') as "criadoEm"
           from unidade u
           join cliente c on c.id = u.cliente_id
           where u.id = $1`,
          [id],
        );
        existente = resultado.rows[0] ?? null;
      } catch (erroConsulta) {
        Logger.error(
          `unidade ${id}: consulta após commit incerto falhou: ${resumirErro(erroConsulta)}`,
        );
        consultaFalhou = true;
      }
      if (existente) return existente;
      if (consultaFalhou) {
        throw new ErroHttp(503, "Não foi possível cadastrar a unidade.");
      }
    }
    if (chave !== null) {
      try {
        await deps.arquivos.apagar({ chave });
      } catch (erroApagar) {
        Logger.error(
          `unidade ${id}: falha ao apagar imagem ${chave}: ${resumirErro(erroApagar)}`,
        );
      }
    }
    throw new ErroHttp(503, "Não foi possível cadastrar a unidade.");
  } finally {
    cliente?.release();
  }

  return {
    id,
    nome: corpo.nome,
    endereco: corpo.endereco,
    telefone: corpo.telefone,
    email: corpo.email,
    horarioDeFuncionamento: corpo.horarioDeFuncionamento,
    responsavel: corpo.responsavel,
    fotoChave: chave,
    clienteId,
    clienteNome: (await deps.pool.query<{ nome: string }>("select nome from cliente where id = $1", [clienteId])).rows[0]?.nome ?? "",
    criadoEm: new Date().toISOString(),
  };
}

export async function atualizarUnidade(
  pedido: {
    autorizacao?: string;
    ator?: AtorGestao;
    id: string;
    corpo: unknown;
    imagem?: ArquivoRecebido;
    removerFoto?: string;
  },
  deps: DependenciasUnidade,
  esquema: EsquemaCorpoUnidade,
): Promise<Unidade> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps, SEM_PERMISSAO));
  recusarClienteIdNaAlteracao(pedido.corpo);

  const lido = esquema.safeParse(pedido.corpo);
  if (!lido.success) {
    throw new ErroHttp(400, lido.error.issues[0]?.message ?? "Preencha Nome.");
  }
  const corpo = lido.data;

  const cliente = await deps.pool.connect();
  let chaveAnterior: string | null = null;
  let chaveNova: string | null = null;
  let arquivoNovo: { bytes: Buffer; tipo: string; ext: string } | null = null;
  let unidadeAtualizada: Unidade | null = null;
  try {
    await cliente.query("begin");
    const valoresAtual: unknown[] = [pedido.id];
    const escopoAtual = escopoDoCliente(ator, "u", valoresAtual);
    const whereAtual = escopoAtual ? `u.id = $1 and ${escopoAtual}` : "u.id = $1";
    const atual = await cliente.query<Unidade>(
      `select
         u.id,
         u.nome,
         u.endereco,
         u.telefone,
         u.email,
         u.horario_de_funcionamento as "horarioDeFuncionamento",
         u.responsavel,
         u.foto_chave as "fotoChave",
         u.cliente_id as "clienteId",
         c.nome as "clienteNome",
         to_char(u.criado_em, 'YYYY-MM-DD"T"HH24:MI:SS."Z"') as "criadoEm"
       from unidade u
       join cliente c on c.id = u.cliente_id
       where ${whereAtual} for update of u`,
      valoresAtual,
    );
    const linha = atual.rows[0];
    if (!linha) throw new ErroHttp(404, "Unidade não encontrada.");

    if (corpo.email !== linha.email) {
      const repetido = await cliente.query<{ id: string }>(
        "select id from unidade where email = $1 and id <> $2",
        [corpo.email, pedido.id],
      );
      if ((repetido.rowCount ?? 0) > 0) {
        throw new ErroHttp(409, "E-mail já cadastrado.");
      }
    }

    chaveAnterior = linha.fotoChave;

    if (pedido.removerFoto === "true") {
      if (chaveAnterior) {
        try {
          await deps.arquivos.apagar({ chave: chaveAnterior });
        } catch {
          // falha ao apagar não impede a atualização
        }
      }
      chaveNova = null;
    } else if (pedido.imagem) {
      const bytes = pedido.imagem.buffer;
      if (bytes.length < 1 || bytes.length > 5_000_000) {
        throw new ErroHttp(400, "A imagem aceita no máximo 5 MB.");
      }
      const detectado = tipoDaImagem(bytes);
      if (!detectado) {
        throw new ErroHttp(400, "A imagem tem que ser JPEG, PNG ou WebP.");
      }
      arquivoNovo = { bytes, ...detectado };
      const destino = `unidade/${pedido.id}/${randomUUID()}.${arquivoNovo.ext}`;
      try {
        await deps.arquivos.guardar({
          chave: destino,
          bytes: arquivoNovo.bytes,
          tipo: arquivoNovo.tipo,
        });
      } catch (erro) {
        Logger.error(`unidade ${pedido.id}: falha ao guardar imagem: ${resumirErro(erro)}`);
        throw new ErroHttp(503, "Não foi possível guardar a imagem.");
      }
      chaveNova = destino;
    } else {
      chaveNova = chaveAnterior;
    }

    const valoresUpdate: unknown[] = [
      corpo.nome,
      corpo.endereco,
      corpo.telefone,
      corpo.email,
      corpo.horarioDeFuncionamento,
      corpo.responsavel,
      chaveNova,
      pedido.id,
    ];
    const escopoUpdate = escopoDoCliente(ator, "unidade", valoresUpdate);
    const whereUpdate = escopoUpdate ? `id = $8 and ${escopoUpdate}` : "id = $8";
    const atualizado = await cliente.query(
      `update unidade
       set nome = $1, endereco = $2, telefone = $3, email = $4,
           horario_de_funcionamento = $5, responsavel = $6, foto_chave = $7
       where ${whereUpdate}`,
      valoresUpdate,
    );
    if (atualizado.rowCount !== 1) {
      throw new ErroHttp(404, "Unidade não encontrada.");
    }

    const campos: [string, string | null, string | null][] = [];
    if (corpo.nome !== linha.nome) campos.push(["nome", linha.nome, corpo.nome]);
    if (corpo.endereco !== linha.endereco) campos.push(["endereco", linha.endereco, corpo.endereco]);
    if (corpo.telefone !== linha.telefone) campos.push(["telefone", linha.telefone, corpo.telefone]);
    if (corpo.email !== linha.email) campos.push(["email", linha.email, corpo.email]);
    if (corpo.horarioDeFuncionamento !== linha.horarioDeFuncionamento) {
      campos.push(["horario_de_funcionamento", linha.horarioDeFuncionamento, corpo.horarioDeFuncionamento]);
    }
    if (corpo.responsavel !== linha.responsavel) {
      campos.push(["responsavel", linha.responsavel, corpo.responsavel]);
    }
    if (chaveNova !== chaveAnterior) {
      campos.push(["foto_chave", chaveAnterior, chaveNova]);
    }

    for (const [campo, anterior, novo] of campos) {
      await cliente.query(
        `insert into auditoria (
           id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
         ) values ($1, now(), $2, 'unidade', $3, 'editar', $4, $5, $6)`,
        [randomUUID(), ator.usuarioId, pedido.id, campo, anterior, novo],
      );
    }

    await cliente.query("commit");

    unidadeAtualizada = {
      id: pedido.id,
      nome: corpo.nome,
      endereco: corpo.endereco,
      telefone: corpo.telefone,
      email: corpo.email,
      horarioDeFuncionamento: corpo.horarioDeFuncionamento,
      responsavel: corpo.responsavel,
      fotoChave: chaveNova,
      clienteId: linha.clienteId,
      clienteNome: linha.clienteNome,
      criadoEm: linha.criadoEm,
    };
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // a transação já foi desfeita
    }
    throw erro;
  } finally {
    cliente.release();
  }

  if (arquivoNovo && chaveAnterior && chaveNova !== chaveAnterior) {
    try {
      await deps.arquivos.apagar({ chave: chaveAnterior });
    } catch (erroApagar) {
      Logger.error(
        `unidade ${pedido.id}: falha ao apagar imagem antiga ${chaveAnterior}: ${resumirErro(erroApagar)}`,
      );
    }
  }

  return unidadeAtualizada!;
}
