import { randomUUID } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Logger } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import {
  type AtorGestao,
  type Dependencias,
  exigirGestaoLocal,
  recusarClienteIdNaAlteracao,
} from "../auth/guard.ts";
import type { PortasArquivo } from "./clientes.arquivos.ts";

const SEM_PERMISSAO = "Sem permissão para cadastrar cliente.";

export type ArquivoRecebido = { buffer: Buffer };

export type ClienteLista = {
  id: string;
  nome: string;
  tipo: string;
  endereco: string | null;
  telefone: string | null;
  email: string | null;
  fotoChave: string | null;
};

export type Cliente = ClienteLista;

export type DependenciasCliente = Dependencias & { arquivos: PortasArquivo };

export type EsquemaCorpoCliente = {
  safeParse(
    valor: unknown,
  ):
    | {
        success: true;
        data: {
          nome: string;
          tipo: "municipio" | "condominio" | "empresa" | "associacao";
          endereco: string;
          telefone: string;
          email: string;
        };
      }
    | { success: false; error: { issues: { message?: string }[] } };
};

const importarModulo = new Function(
  "especificador",
  "return import(especificador)",
) as (especificador: string) => Promise<{ corpoCliente: EsquemaCorpoCliente }>;

export function carregarCorpoCliente(diretorio: string): Promise<EsquemaCorpoCliente> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/cliente.ts");
  return importarModulo(pathToFileURL(arquivo).href).then((modulo) => modulo.corpoCliente);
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

const SELECT_CLIENTE = `select
  id,
  nome,
  tipo,
  endereco,
  telefone,
  email,
  foto_chave as "fotoChave"
from cliente`;

export async function listarClientes(
  autorizacao: string | undefined,
  deps: Dependencias,
  atorRecebido?: AtorGestao,
): Promise<ClienteLista[]> {
  const ator = atorRecebido ?? (await exigirGestaoLocal(autorizacao, deps, SEM_PERMISSAO));
  if (ator.perfil === "gestor") {
    if (!ator.clienteId) return [];
    const linhas = await deps.pool.query<ClienteLista>(
      `${SELECT_CLIENTE}
       where id = $1
       order by nome, id`,
      [ator.clienteId],
    );
    return linhas.rows;
  }
  const linhas = await deps.pool.query<ClienteLista>(
    `${SELECT_CLIENTE}
     order by nome, id`,
  );
  return linhas.rows;
}

export async function obterCliente(
  autorizacao: string | undefined,
  id: string,
  deps: Dependencias,
  atorRecebido?: AtorGestao,
): Promise<Cliente> {
  const ator = atorRecebido ?? (await exigirGestaoLocal(autorizacao, deps, SEM_PERMISSAO));
  if (ator.perfil === "gestor" && ator.clienteId !== id) {
    throw new ErroHttp(404, "Cliente não encontrado.");
  }
  const linhas = await deps.pool.query<Cliente>(`${SELECT_CLIENTE} where id = $1`, [id]);
  const linha = linhas.rows[0];
  if (!linha) throw new ErroHttp(404, "Cliente não encontrado.");
  return linha;
}

export async function criarCliente(
  pedido: { autorizacao?: string; ator?: AtorGestao; corpo: unknown; imagem?: ArquivoRecebido },
  deps: DependenciasCliente,
  esquema: EsquemaCorpoCliente,
): Promise<Cliente> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps, SEM_PERMISSAO));
  if (ator.perfil !== "admin") {
    throw new ErroHttp(403, SEM_PERMISSAO);
  }

  const lido = esquema.safeParse(pedido.corpo);
  if (!lido.success) {
    throw new ErroHttp(400, lido.error.issues[0]?.message ?? "Preencha Nome.");
  }
  const corpo = lido.data;

  if (!pedido.imagem) {
    throw new ErroHttp(400, "Envie a foto.");
  }
  const bytes = pedido.imagem.buffer;
  if (bytes.length < 1 || bytes.length > 5_000_000) {
    throw new ErroHttp(400, "A imagem aceita no máximo 5 MB.");
  }
  const detectado = tipoDaImagem(bytes);
  if (!detectado) {
    throw new ErroHttp(400, "A imagem tem que ser JPEG, PNG ou WebP.");
  }
  const arquivo = { bytes, ...detectado };

  const id = randomUUID();
  const destino = `cliente/${id}/${randomUUID()}.${arquivo.ext}`;
  try {
    await deps.arquivos.guardar({
      chave: destino,
      bytes: arquivo.bytes,
      tipo: arquivo.tipo,
    });
  } catch (erro) {
    Logger.error(`cliente ${id}: falha ao guardar imagem: ${resumirErro(erro)}`);
    try {
      await deps.arquivos.apagar({ chave: destino });
    } catch (erroApagar) {
      Logger.error(
        `cliente ${id}: falha ao apagar imagem após erro no guardar ${destino}: ${resumirErro(erroApagar)}`,
      );
    }
    throw new ErroHttp(503, "Não foi possível guardar a imagem.");
  }

  let cliente: PoolClient | null = null;
  let commitTentado = false;
  try {
    cliente = await deps.pool.connect();
    await cliente.query("begin");
    await cliente.query(
      `insert into cliente (id, nome, tipo, endereco, telefone, email, foto_chave)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [id, corpo.nome, corpo.tipo, corpo.endereco, corpo.telefone, corpo.email, destino],
    );
    await cliente.query(
      `insert into auditoria (
         id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
       ) values ($1, now(), $2, 'cliente', $3, 'criar', null, null, null)`,
      [randomUUID(), ator.usuarioId, id],
    );
    commitTentado = true;
    await cliente.query("commit");
  } catch (erro) {
    Logger.error(`cliente ${id}: falha ao cadastrar: ${resumirErro(erro)}`);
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
      try {
        const resultado = await deps.pool.query<Cliente>(`${SELECT_CLIENTE} where id = $1`, [id]);
        if (resultado.rows[0]) return resultado.rows[0];
      } catch (erroConsulta) {
        Logger.error(`cliente ${id}: consulta após commit incerto falhou: ${resumirErro(erroConsulta)}`);
      }
    }
    try {
      await deps.arquivos.apagar({ chave: destino });
    } catch (erroApagar) {
      Logger.error(`cliente ${id}: falha ao apagar imagem ${destino}: ${resumirErro(erroApagar)}`);
    }
    throw new ErroHttp(503, "Não foi possível cadastrar o cliente.");
  } finally {
    cliente?.release();
  }

  return {
    id,
    nome: corpo.nome,
    tipo: corpo.tipo,
    endereco: corpo.endereco,
    telefone: corpo.telefone,
    email: corpo.email,
    fotoChave: destino,
  };
}

export async function alterarCliente(
  pedido: {
    autorizacao?: string;
    ator?: AtorGestao;
    id: string;
    corpo: unknown;
    imagem?: ArquivoRecebido;
  },
  deps: DependenciasCliente,
  esquema: EsquemaCorpoCliente,
): Promise<Cliente> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps, SEM_PERMISSAO));
  if (ator.perfil !== "admin") {
    throw new ErroHttp(403, SEM_PERMISSAO);
  }
  recusarClienteIdNaAlteracao(pedido.corpo);

  const lido = esquema.safeParse(pedido.corpo);
  if (!lido.success) {
    throw new ErroHttp(400, lido.error.issues[0]?.message ?? "Preencha Nome.");
  }
  const corpo = lido.data;

  const cliente = await deps.pool.connect();
  let chaveAnterior: string | null = null;
  let chaveNova: string | null = null;
  let atualizado: Cliente | null = null;
  try {
    await cliente.query("begin");
    const atual = await cliente.query<Cliente>(`${SELECT_CLIENTE} where id = $1 for update`, [
      pedido.id,
    ]);
    const linha = atual.rows[0];
    if (!linha) throw new ErroHttp(404, "Cliente não encontrado.");

    if (linha.endereco && !corpo.endereco) {
      throw new ErroHttp(400, "Preencha Endereço.");
    }
    if (linha.telefone && !corpo.telefone) {
      throw new ErroHttp(400, "Preencha Telefone.");
    }
    if (linha.email && !corpo.email) {
      throw new ErroHttp(400, "Preencha E-mail.");
    }

    chaveAnterior = linha.fotoChave;

    if (pedido.imagem) {
      const bytes = pedido.imagem.buffer;
      if (bytes.length < 1 || bytes.length > 5_000_000) {
        throw new ErroHttp(400, "A imagem aceita no máximo 5 MB.");
      }
      const detectado = tipoDaImagem(bytes);
      if (!detectado) {
        throw new ErroHttp(400, "A imagem tem que ser JPEG, PNG ou WebP.");
      }
      const destino = `cliente/${pedido.id}/${randomUUID()}.${detectado.ext}`;
      try {
        await deps.arquivos.guardar({
          chave: destino,
          bytes,
          tipo: detectado.tipo,
        });
      } catch (erro) {
        Logger.error(`cliente ${pedido.id}: falha ao guardar imagem: ${resumirErro(erro)}`);
        throw new ErroHttp(503, "Não foi possível guardar a imagem.");
      }
      chaveNova = destino;
    } else {
      chaveNova = chaveAnterior;
    }

    await cliente.query(
      `update cliente
       set nome = $1, tipo = $2, endereco = $3, telefone = $4, email = $5, foto_chave = $6
       where id = $7`,
      [corpo.nome, corpo.tipo, corpo.endereco, corpo.telefone, corpo.email, chaveNova, pedido.id],
    );

    await cliente.query(
      `insert into auditoria (
         id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
       ) values ($1, now(), $2, 'cliente', $3, 'alterar', null, null, null)`,
      [randomUUID(), ator.usuarioId, pedido.id],
    );

    await cliente.query("commit");
    atualizado = {
      id: pedido.id,
      nome: corpo.nome,
      tipo: corpo.tipo,
      endereco: corpo.endereco,
      telefone: corpo.telefone,
      email: corpo.email,
      fotoChave: chaveNova,
    };
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // a transação já foi desfeita
    }
    if (chaveNova && chaveNova !== chaveAnterior) {
      try {
        await deps.arquivos.apagar({ chave: chaveNova });
      } catch (erroApagar) {
        Logger.error(
          `cliente ${pedido.id}: falha ao apagar imagem nova ${chaveNova}: ${resumirErro(erroApagar)}`,
        );
      }
    }
    if (erro instanceof ErroHttp) throw erro;
    Logger.error(`cliente ${pedido.id}: falha ao alterar: ${resumirErro(erro)}`);
    throw new ErroHttp(503, "Não foi possível alterar o cliente.");
  } finally {
    cliente.release();
  }

  if (chaveAnterior && chaveNova && chaveAnterior !== chaveNova) {
    try {
      await deps.arquivos.apagar({ chave: chaveAnterior });
    } catch (erroApagar) {
      Logger.error(
        `cliente ${pedido.id}: falha ao apagar imagem antiga ${chaveAnterior}: ${resumirErro(erroApagar)}`,
      );
    }
  }

  return atualizado!;
}

export async function obterFotoCliente(
  autorizacao: string | undefined,
  id: string,
  deps: DependenciasCliente,
  atorRecebido?: AtorGestao,
): Promise<{ bytes: Buffer; tipo: string }> {
  const ator = atorRecebido ?? (await exigirGestaoLocal(autorizacao, deps, SEM_PERMISSAO));
  if (ator.perfil === "gestor" && ator.clienteId !== id) {
    throw new ErroHttp(404, "Cliente não encontrado.");
  }
  const linhas = await deps.pool.query<{ foto_chave: string | null }>(
    "select foto_chave from cliente where id = $1",
    [id],
  );
  const linha = linhas.rows[0];
  if (!linha) throw new ErroHttp(404, "Cliente não encontrado.");
  if (!linha.foto_chave) throw new ErroHttp(404, "Foto não encontrada.");
  const arquivo = await deps.arquivos.obter({ chave: linha.foto_chave });
  if (!arquivo) throw new ErroHttp(404, "Foto não encontrada.");
  return arquivo;
}

export async function resolverClienteDoCadastro(
  pool: Pool,
  ator: { perfil: "admin" | "gestor"; clienteId: string | null },
  clienteId: string | undefined,
): Promise<string> {
  if (ator.perfil === "gestor") {
    if (!ator.clienteId) {
      throw new ErroHttp(403, "Sem permissão para este cliente.");
    }
    if (clienteId !== undefined && clienteId !== ator.clienteId) {
      throw new ErroHttp(403, "Sem permissão para este cliente.");
    }
    return ator.clienteId;
  }
  if (!clienteId) {
    throw new ErroHttp(400, "Escolha o cliente.");
  }
  const existe = await pool.query("select id from cliente where id = $1", [clienteId]);
  if (!existe.rows[0]) {
    throw new ErroHttp(400, "Escolha o cliente.");
  }
  return clienteId;
}

export function recusarClienteDoAdministrador(clienteId: string | undefined): void {
  if (clienteId !== undefined) {
    throw new ErroHttp(400, "Administrador não fica em cliente.");
  }
}
