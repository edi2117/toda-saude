import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { ErroHttp } from "./erro.ts";
import type { IdentidadeToken, PortasAutenticacao, UsuarioAdmin } from "./portas";

export type Dependencias = {
  pool: Pool;
  portas: PortasAutenticacao;
};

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
  if (!resolvida.papeis.includes("gestao")) {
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
  if (resolvida.papeis.includes("gestao")) {
    if (!resolvida.nome) {
      throw new ErroHttp(401, "Sessão inválida.");
    }
    await garantirAdministrador(deps.pool, identidade.sub, resolvida.email, resolvida.nome);
  }
  const linha = await deps.pool.query<{
    id: string;
    tipo: string;
    email: string;
    situacao: string;
  }>("select id, tipo, email, situacao from usuario where conta_id = $1", [identidade.sub]);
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
    let admin: UsuarioAdmin;
    try {
      admin = await portas.lerUsuario(identidade.sub);
    } catch (erro) {
      if (erro instanceof ErroHttp) throw erro;
      throw new ErroHttp(502, "Não foi possível confirmar o login.");
    }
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
  try {
    await pool.query(
      `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
       values ($1, $2, $3, $4, 'administrador', 'ativo', 'admin', null)`,
      [id, sub, email, nome],
    );
    return id;
  } catch (erro) {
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
