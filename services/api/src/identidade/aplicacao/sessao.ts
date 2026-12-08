import { ErroHttp } from "../../compartilhado/erro.ts";
import type { Dependencias } from "../../compartilhado/dependencias.ts";
import type { IdentidadeToken, PortasKeycloak, UsuarioAdmin } from "../dominio/portas.ts";

export async function exigirGestao(
  autorizacao: string | undefined,
  deps: Dependencias,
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
    throw new ErroHttp(403, "Sem permissão para cadastrar profissional.");
  }
  if (!resolvida.nome) {
    throw new ErroHttp(401, "Sessão inválida.");
  }

  const usuarioId = await deps.usuarios.garantirAdministrador(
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
  keycloakId: string;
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
    await deps.usuarios.garantirAdministrador(
      identidade.sub,
      resolvida.email,
      resolvida.nome,
    );
  }
  const row = await deps.usuarios.buscarSessao(identidade.sub);
  if (!row) {
    throw new ErroHttp(401, "Sessão inválida.");
  }
  return {
    usuarioId: row.id,
    keycloakId: identidade.sub,
    tipo: row.tipo,
    email: row.email,
    situacao: row.situacao,
    papeis: resolvida.papeis,
  };
}

function tokenDoBearer(autorizacao: string | undefined): string | null {
  if (!autorizacao) return null;
  const partes = autorizacao.split(" ");
  if (partes.length !== 2 || partes[0] !== "Bearer" || !partes[1]) return null;
  return partes[1];
}

async function resolverIdentidade(
  identidade: IdentidadeToken,
  portas: PortasKeycloak,
): Promise<{ email: string; nome: string; papeis: string[] }> {
  let email = identidade.email?.trim() ?? "";
  let nome = identidade.name?.trim() ?? "";
  let papeis = identidade.realmRoles;
  let username = identidade.preferredUsername?.trim() ?? "";

  if (papeis === undefined || !email || !nome) {
    let admin: UsuarioAdmin;
    try {
      admin = await portas.lerUsuario(identidade.sub);
    } catch (erro) {
      if (erro instanceof ErroHttp) throw erro;
      throw new ErroHttp(502, "Não foi possível confirmar o login.");
    }
    if (papeis === undefined) papeis = admin.realmRoles;
    if (!email) email = admin.email?.trim() ?? "";
    if (!nome) {
      nome = `${admin.firstName ?? ""} ${admin.lastName ?? ""}`.trim().replace(/\s+/g, " ");
    }
    if (!nome) nome = (admin.username ?? username).trim();
  }

  if (!nome) nome = username;
  return { email: email.toLowerCase(), nome, papeis: papeis ?? [] };
}
