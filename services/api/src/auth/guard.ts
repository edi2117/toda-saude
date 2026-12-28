import { randomUUID } from "node:crypto";
import { Logger } from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "./erro.ts";
import type { IdentidadeToken, PortasAutenticacao, UsuarioAdmin } from "./portas.ts";

const logger = new Logger("AuthGuard");

export type Dependencias = {
  pool: Pool;
  portas: PortasAutenticacao;
};

export type AtorGestao = {
  usuarioId: string;
  perfil: "admin" | "gestor";
  clienteId: string | null;
};

export const PAPEIS_CLINICOS = new Set(["medicina", "enfermagem", "odontologia", "apoio"]);

const CONFLITOS_PRESERVADOS = new Set([
  "Não é possível inativar a própria conta.",
  "Não é possível inativar o último administrador ativo.",
  "Usuário já está inativo.",
  "A senha já foi definida.",
]);

export function escopoDoCliente(
  ator: AtorGestao,
  alias: string,
  valores: unknown[],
): string {
  if (ator.perfil === "admin") return "";
  if (!ator.clienteId) {
    throw new ErroHttp(403, "Sem permissão.");
  }
  valores.push(ator.clienteId);
  return `${alias}.cliente_id = $${valores.length}`;
}

export function conflitoDoGestor(
  ator: AtorGestao | undefined,
  mensagem: string,
): string {
  if (ator?.perfil !== "gestor") return mensagem;
  if (CONFLITOS_PRESERVADOS.has(mensagem)) return mensagem;
  return "Cadastro já existe.";
}

export function registrarConflitoDoGestor(
  ator: AtorGestao | undefined,
  mensagemOriginal: string,
  pedido?: { method?: string; path?: string; url?: string },
): string {
  const mensagem = conflitoDoGestor(ator, mensagemOriginal);
  if (ator?.perfil === "gestor" && !CONFLITOS_PRESERVADOS.has(mensagemOriginal)) {
    const metodo = pedido?.method ?? "";
    const caminhoBruto = pedido?.path ?? pedido?.url ?? "";
    const caminho = caminhoBruto.split("?")[0];
    logger.warn(
      JSON.stringify({
        evento: "conflito_gestor",
        usuarioId: ator.usuarioId,
        clienteId: ator.clienteId,
        metodo,
        caminho,
        quando: new Date().toISOString(),
      }),
    );
  }
  return mensagem;
}

export function lerErroHttp(erro: unknown): { status: number; message: string } | null {
  if (erro instanceof ErroHttp) return erro;
  if (erro instanceof Error) {
    const status = (erro as Error & { status?: unknown }).status;
    if (typeof status === "number") {
      return { status, message: erro.message };
    }
  }
  return null;
}

export async function lerContaAutenticacao(
  sub: string,
  portas: PortasAutenticacao,
  prazoMs?: number,
): Promise<UsuarioAdmin> {
  try {
    return await portas.lerUsuario(sub, prazoMs);
  } catch (erro) {
    const http = lerErroHttp(erro);
    if (http) throw new ErroHttp(http.status, http.message);
    throw new ErroHttp(502, "Não foi possível confirmar o login.");
  }
}

export function parPapelPerfilValido(
  papeis: string[],
  perfil: string,
): boolean {
  const temGestao = papeis.includes("gestao");
  const temGestaoUnidade = papeis.includes("gestao_unidade");
  if (perfil === "admin") return temGestao && !temGestaoUnidade;
  if (perfil === "gestor") return temGestaoUnidade && !temGestao;
  if (perfil === "profissional") {
    return papeis.length > 0 && papeis.every((papel) => PAPEIS_CLINICOS.has(papel));
  }
  return false;
}

export async function exigirGestaoLocal(
  autorizacao: string | undefined,
  deps: Dependencias,
  mensagemSemPermissao = "Sem permissão para cadastrar profissional.",
): Promise<AtorGestao> {
  const token = tokenDoBearer(autorizacao);
  if (!token) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  const identidade = await deps.portas.verificarToken(token);
  if (!identidade?.sub) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  const conta = await lerContaAutenticacao(identidade.sub, deps.portas);
  const email = (conta.email ?? "").trim();
  const nome =
    (conta.nome ?? "").trim().replace(/\s+/g, " ") ||
    (conta.username ?? "").trim();
  if (!email || !nome) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  const papeis = conta.papeis ?? [];
  if (!papeis.includes("gestao") && !papeis.includes("gestao_unidade")) {
    throw new ErroHttp(403, mensagemSemPermissao);
  }

  const linha = await deps.pool.query<{
    id: string;
    perfil: string;
    situacao: string;
    cliente_id: string | null;
  }>("select id, perfil, situacao, cliente_id from usuario where conta_id = $1", [
    identidade.sub,
  ]);
  const row = linha.rows[0];
  if (!row) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  if (!parPapelPerfilValido(papeis, row.perfil)) {
    throw new ErroHttp(403, mensagemSemPermissao);
  }

  if (row.situacao !== "ativo") {
    throw new ErroHttp(403, "Esta conta está inativa.");
  }

  if (conta.senhaTemporaria === true) {
    throw new ErroHttp(403, "Troque a senha para entrar.");
  }

  if (row.perfil === "gestor" && !row.cliente_id) {
    throw new ErroHttp(403, mensagemSemPermissao);
  }

  return {
    usuarioId: row.id,
    perfil: row.perfil as "admin" | "gestor",
    clienteId: row.perfil === "admin" ? null : row.cliente_id,
  };
}

export async function exigirGestao(
  autorizacao: string | undefined,
  deps: Dependencias,
  mensagemSemPermissao = "Sem permissão para cadastrar profissional.",
): Promise<{ usuarioId: string }> {
  const token = tokenDoBearer(autorizacao);
  if (!token) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  const identidade = await deps.portas.verificarToken(token);
  if (!identidade?.sub) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  const resolvida = await resolverIdentidade(identidade, deps.portas);
  if (!resolvida.email) {
    throw new ErroHttp(401, "Sessão inválida.");
  }
  if (
    !resolvida.papeis.includes("gestao") &&
    !resolvida.papeis.includes("gestao_unidade")
  ) {
    throw new ErroHttp(403, mensagemSemPermissao);
  }

  const conta = await lerContaAutenticacao(identidade.sub, deps.portas);
  if (!conta.papeis.includes("gestao")) {
    throw new ErroHttp(403, mensagemSemPermissao);
  }
  if (!resolvida.nome) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  const usuarioId = await garantirAdministrador(
    deps.pool,
    identidade.sub,
    resolvida.email,
    resolvida.nome,
  );

  const local = await deps.pool.query<{ perfil: string; situacao: string }>(
    "select perfil, situacao from usuario where id = $1",
    [usuarioId],
  );
  const row = local.rows[0];
  if (!row || row.perfil !== "admin") {
    throw new ErroHttp(403, "Sem permissão.");
  }
  if (row.situacao !== "ativo") {
    throw new ErroHttp(403, "Esta conta está inativa.");
  }
  if (conta.senhaTemporaria === true) {
    throw new ErroHttp(403, "Troque a senha para entrar.");
  }

  return { usuarioId };
}

export async function abrirSessao(
  autorizacao: string | undefined,
  deps: Dependencias,
): Promise<{
  usuarioId: string;
  contaId: string;
  tipo: string;
  email: string;
  situacao: string;
  papeis: string[];
}> {
  const token = tokenDoBearer(autorizacao);
  if (!token) {
    throw new ErroHttp(401, "Sessão inválida.");
  }
  const identidade = await deps.portas.verificarToken(token);
  if (!identidade?.sub) {
    throw new ErroHttp(401, "Sessão inválida.");
  }
  const resolvida = await resolverIdentidade(identidade, deps.portas);
  if (!resolvida.email) {
    throw new ErroHttp(401, "Sessão inválida.");
  }
  if (
    resolvida.papeis.includes("gestao") ||
    resolvida.papeis.includes("gestao_unidade")
  ) {
    const conta = await lerContaAutenticacao(identidade.sub, deps.portas);
    if (conta.papeis.includes("gestao")) {
      if (!resolvida.nome) {
        throw new ErroHttp(401, "Sessão inválida.");
      }
      await garantirAdministrador(
        deps.pool,
        identidade.sub,
        resolvida.email,
        resolvida.nome,
      );
    }
  }
  const linha = await deps.pool.query<{
    id: string;
    tipo: string;
    email: string;
    situacao: string;
  }>("select id, tipo, email, situacao from usuario where conta_id = $1", [
    identidade.sub,
  ]);
  const row = linha.rows[0];
  if (!row) {
    throw new ErroHttp(401, "Sessão inválida.");
  }
  return {
    usuarioId: row.id,
    contaId: identidade.sub,
    tipo: row.tipo,
    email: row.email,
    situacao: row.situacao,
    papeis: resolvida.papeis,
  };
}

export function tokenDoBearer(autorizacao: string | undefined): string | null {
  if (!autorizacao) return null;
  const partes = autorizacao.split(" ");
  if (partes.length !== 2 || partes[0] !== "Bearer" || !partes[1]) return null;
  return partes[1];
}

export async function resolverIdentidade(
  identidade: IdentidadeToken,
  portas: PortasAutenticacao,
): Promise<{ email: string; nome: string; papeis: string[] }> {
  let email = identidade.email?.trim() ?? "";
  let nome = identidade.name?.trim() ?? "";
  let papeis = identidade.papeis;
  let username = identidade.preferredUsername?.trim() ?? "";

  if (papeis === undefined || !email || !nome) {
    const admin = await lerContaAutenticacao(identidade.sub, portas);
    if (papeis === undefined) papeis = admin.papeis;
    if (!email) email = admin.email?.trim() ?? "";
    if (!nome) {
      nome = (admin.nome ?? "").trim().replace(/\s+/g, " ");
    }
    if (!nome) nome = (admin.username ?? username).trim();
  }

  if (!nome) nome = username;
  return { email: email.toLowerCase(), nome, papeis: papeis ?? [] };
}

async function garantirAdministrador(
  pool: Pool,
  sub: string,
  email: string,
  nome: string,
): Promise<string> {
  const existente = await pool.query<{ id: string; situacao: string }>(
    "select id, situacao from usuario where conta_id = $1",
    [sub],
  );
  if (existente.rows[0]) return idDeAdministradorAtivo(existente.rows[0]);

  const id = randomUUID();
  const cliente = await pool.connect();
  let liberado = false;
  try {
    await cliente.query("begin");
    await cliente.query(
      `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       values ($1, $2, $3, $4, 'administrador', 'ativo', 'admin', null)`,
      [id, sub, email, nome],
    );
    await cliente.query(
      `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao)
       values ($1, now(), $2, 'usuario', $2, 'admin-bootstrap')`,
      [randomUUID(), id],
    );
    await cliente.query("commit");
    cliente.release();
    liberado = true;
    logger.log(`admin criado conta_id=${sub}`);
    return id;
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      /* transação já encerrada */
    }
    if (!liberado) {
      cliente.release();
      liberado = true;
    }
    if (!ehUnico(erro)) throw erro;
    if (erro.constraint === "usuario_conta_id_key") {
      const deNovo = await pool.query<{ id: string; situacao: string }>(
        "select id, situacao from usuario where conta_id = $1",
        [sub],
      );
      if (deNovo.rows[0]) return idDeAdministradorAtivo(deNovo.rows[0]);
    }
    const tipo = await pool.query<{ tipo: string }>(
      "select tipo from usuario where lower(email) = $1",
      [email],
    );
    const nomeTipo = tipo.rows[0]?.tipo;
    if (!nomeTipo) throw erro;
    throw new ErroHttp(409, `E-mail já cadastrado como ${nomeTipo}.`);
  }
}

function idDeAdministradorAtivo(usuario: { id: string; situacao: string }): string {
  if (usuario.situacao === "bloqueado") {
    throw new ErroHttp(403, "Esta conta está inativa.");
  }
  return usuario.id;
}

export function recusarClienteIdNaAlteracao(corpo: unknown): void {
  if (corpo !== null && typeof corpo === "object" && Object.hasOwn(corpo, "clienteId")) {
    throw new ErroHttp(400, "Cliente não muda neste cadastro.");
  }
}

function ehUnico(erro: unknown): erro is { code: string; constraint?: string } {
  return (
    typeof erro === "object" &&
    erro !== null &&
    "code" in erro &&
    (erro as { code?: string }).code === "23505"
  );
}
