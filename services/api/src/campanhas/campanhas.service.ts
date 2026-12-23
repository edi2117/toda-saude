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
} from "../auth/guard.ts";
import { resolverClienteDoCadastro } from "../clientes/clientes.service.ts";
import type { PortasArquivo } from "./arquivos.ts";

const SEM_PERMISSAO = "Sem permissão para cadastrar campanha.";

export type ArquivoRecebido = { buffer: Buffer };

export type CorpoCampanha = {
  titulo: string;
  subtitulo: string;
  descricao: string;
  inicio: string;
  fim: string;
  exibirNaWeb: "true" | "false";
  clienteId?: string;
};

export type EsquemaCorpoCampanha = {
  safeParse(
    valor: unknown,
  ):
    | { success: true; data: CorpoCampanha }
    | { success: false; error: { issues: { message?: string }[] } };
};

export type DependenciasCampanha = Dependencias & { arquivos: PortasArquivo };

export type Campanha = {
  id: string;
  titulo: string;
  subtitulo: string;
  inicio: string;
  fim: string;
  descricao: string;
  exibirNaWeb: boolean;
  temImagem: boolean;
  clienteId: string;
  clienteNome: string;
};

const importarModulo = new Function(
  "especificador",
  "return import(especificador)",
) as (especificador: string) => Promise<{
  corpoCampanha: EsquemaCorpoCampanha;
  corpoCampanhaCriacao: EsquemaCorpoCampanha;
}>;

export function carregarCorpoCampanha(diretorio: string): Promise<EsquemaCorpoCampanha> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/campanha.ts");
  return importarModulo(pathToFileURL(arquivo).href).then(
    (modulo) => modulo.corpoCampanha,
  );
}

export function carregarCorpoCampanhaCriacao(diretorio: string): Promise<EsquemaCorpoCampanha> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/campanha.ts");
  return importarModulo(pathToFileURL(arquivo).href).then(
    (modulo) => modulo.corpoCampanhaCriacao,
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

export async function listarCampanhas(
  autorizacao: string | undefined,
  deps: DependenciasCampanha,
  atorRecebido?: AtorGestao,
): Promise<Campanha[]> {
  const ator = atorRecebido ?? (await exigirGestaoLocal(autorizacao, deps, SEM_PERMISSAO));
  const valores: unknown[] = [];
  const escopo = escopoDoCliente(ator, "c", valores);
  const where = escopo ? `where ${escopo}` : "";
  const resultado = await deps.pool.query<Campanha>(
    `select
       c.id,
       c.titulo,
       c.subtitulo,
       to_char(c.inicio, 'YYYY-MM-DD') as inicio,
       to_char(c.fim, 'YYYY-MM-DD') as fim,
       c.descricao,
       c.exibir_na_web as "exibirNaWeb",
       c.imagem_chave is not null as "temImagem",
       c.cliente_id as "clienteId",
       cl.nome as "clienteNome"
     from campanha c
     join cliente cl on cl.id = c.cliente_id
     ${where}
     order by c.inicio, c.titulo`,
    valores,
  );
  return resultado.rows;
}

const TIPOS_DE_IMAGEM: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function lerImagemCampanha(
  pedido: { autorizacao?: string; ator?: AtorGestao; id: string },
  deps: DependenciasCampanha,
): Promise<{ bytes: Buffer; tipo: string }> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps, SEM_PERMISSAO));
  if (!UUID.test(pedido.id)) throw new ErroHttp(404, "Campanha não encontrada.");
  const valores: unknown[] = [pedido.id];
  const escopo = escopoDoCliente(ator, "c", valores);
  const where = escopo ? `c.id = $1 and ${escopo}` : "c.id = $1";
  const linha = await deps.pool.query<{ chave: string | null }>(
    `select c.imagem_chave as chave from campanha c where ${where}`,
    valores,
  );
  if (linha.rowCount === 0) throw new ErroHttp(404, "Campanha não encontrada.");
  const chave = linha.rows[0]?.chave ?? null;
  if (chave === null) throw new ErroHttp(404, "A campanha não tem imagem.");
  const tipo = TIPOS_DE_IMAGEM[chave.split(".").pop()?.toLowerCase() ?? ""];
  if (!tipo) throw new ErroHttp(503, "Não foi possível carregar a imagem.");
  let objeto: { bytes: Buffer } | null;
  try {
    objeto = await deps.arquivos.ler({ chave });
  } catch (erro) {
    Logger.error(`campanha ${pedido.id}: falha ao ler imagem ${chave}: ${resumirErro(erro)}`);
    throw new ErroHttp(503, "Não foi possível carregar a imagem.");
  }
  if (objeto === null) throw new ErroHttp(404, "A imagem da campanha não foi encontrada.");
  return { bytes: objeto.bytes, tipo };
}

export async function criarCampanha(
  pedido: { autorizacao?: string; ator?: AtorGestao; corpo: unknown; imagem?: ArquivoRecebido },
  deps: DependenciasCampanha,
  esquema: EsquemaCorpoCampanha,
): Promise<Campanha> {
  const ator = pedido.ator ?? (await exigirGestaoLocal(pedido.autorizacao, deps, SEM_PERMISSAO));

  const lido = esquema.safeParse(pedido.corpo);
  if (!lido.success) {
    throw new ErroHttp(400, lido.error.issues[0]?.message ?? "Preencha Título.");
  }
  const corpo = lido.data;
  const clienteId = await resolverClienteDoCadastro(
    deps.pool,
    ator,
    corpo.clienteId,
  );

  if (corpo.exibirNaWeb === "true" && !pedido.imagem) {
    throw new ErroHttp(400, "Para exibir na web, a imagem do folder é obrigatória.");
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
    const destino = `campanha/${id}/${randomUUID()}.${arquivo.ext}`;
    try {
      await deps.arquivos.guardar({
        chave: destino,
        bytes: arquivo.bytes,
        tipo: arquivo.tipo,
      });
    } catch (erro) {
      Logger.error(`campanha ${id}: falha ao guardar imagem: ${resumirErro(erro)}`);
      try {
        await deps.arquivos.apagar({ chave: destino });
      } catch (erroApagar) {
        Logger.error(
          `campanha ${id}: falha ao apagar imagem após erro no guardar ${destino}: ${resumirErro(erroApagar)}`,
        );
      }
      throw new ErroHttp(503, "Não foi possível guardar a imagem.");
    }
    chave = destino;
  }

  const exibirNaWeb = corpo.exibirNaWeb === "true";
  let cliente: PoolClient | null = null;
  let commitTentado = false;
  try {
    cliente = await deps.pool.connect();
    await cliente.query("begin");
    await cliente.query(
      `insert into campanha (
         id, titulo, subtitulo, descricao, inicio, fim, exibir_na_web, imagem_chave, cliente_id
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        id,
        corpo.titulo,
        corpo.subtitulo,
        corpo.descricao,
        corpo.inicio,
        corpo.fim,
        exibirNaWeb,
        chave,
        clienteId,
      ],
    );
    await cliente.query(
      `insert into auditoria (
         id, quando, autor_id, ficha, ficha_id, acao, campo, valor_anterior, valor_novo
       ) values ($1, now(), $2, 'campanha', $3, 'criar', null, null, null)`,
      [randomUUID(), ator.usuarioId, id],
    );
    commitTentado = true;
    await cliente.query("commit");
  } catch (erro) {
    Logger.error(`campanha ${id}: falha ao cadastrar: ${resumirErro(erro)}`);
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
      let existente: Campanha | null = null;
      let consultaFalhou = false;
      try {
        const resultado = await deps.pool.query<Campanha>(
          `select
             c.id,
             c.titulo,
             c.subtitulo,
             to_char(c.inicio, 'YYYY-MM-DD') as inicio,
             to_char(c.fim, 'YYYY-MM-DD') as fim,
             c.descricao,
             c.exibir_na_web as "exibirNaWeb",
             c.imagem_chave is not null as "temImagem",
             c.cliente_id as "clienteId",
             cl.nome as "clienteNome"
           from campanha c
           join cliente cl on cl.id = c.cliente_id
           where c.id = $1`,
          [id],
        );
        existente = resultado.rows[0] ?? null;
      } catch (erroConsulta) {
        Logger.error(
          `campanha ${id}: consulta após commit incerto falhou: ${resumirErro(erroConsulta)}`,
        );
        consultaFalhou = true;
      }
      if (existente) return existente;
      if (consultaFalhou) {
        // resultado do commit é incerto: manter o objeto é melhor que quebrar a linha
        throw new ErroHttp(503, "Não foi possível cadastrar a campanha.");
      }
    }
    if (chave !== null) {
      try {
        await deps.arquivos.apagar({ chave });
      } catch (erroApagar) {
        Logger.error(
          `campanha ${id}: falha ao apagar imagem ${chave}: ${resumirErro(erroApagar)}`,
        );
        // falha do apagar não muda a resposta
      }
    }
    throw new ErroHttp(503, "Não foi possível cadastrar a campanha.");
  } finally {
    cliente?.release();
  }

  const clienteNome =
    (await deps.pool.query<{ nome: string }>("select nome from cliente where id = $1", [clienteId]))
      .rows[0]?.nome ?? "";

  return {
    id,
    titulo: corpo.titulo,
    subtitulo: corpo.subtitulo,
    inicio: corpo.inicio,
    fim: corpo.fim,
    descricao: corpo.descricao,
    exibirNaWeb,
    temImagem: chave !== null,
    clienteId,
    clienteNome,
  };
}
