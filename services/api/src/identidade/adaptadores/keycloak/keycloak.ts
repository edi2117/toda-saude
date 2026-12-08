import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { ErroHttp, RejeicaoUsername } from "../../../compartilhado/erro.ts";
import type { AtualizacaoLogin, IdentidadeToken, NovoLogin, PortasKeycloak, UsuarioAdmin } from "../../dominio/portas.ts";

export function portasDoAmbiente(
  env: NodeJS.ProcessEnv = process.env,
): PortasKeycloak {
  const url = env.KEYCLOAK_URL?.replace(/\/$/, "");
  const realm = env.KEYCLOAK_REALM;
  if (!url || !realm) {
    throw new Error("KEYCLOAK_URL ausente");
  }

  const jwks = createRemoteJWKSet(
    new URL(`${url}/realms/${realm}/protocol/openid-connect/certs`),
  );
  return {
    async verificarToken(token) {
      try {
        const { payload } = await jwtVerify(token, jwks);
        const sub = typeof payload.sub === "string" ? payload.sub : "";
        if (!sub) return null;
        return identidadeDoPayload(sub, payload);
      } catch {
        return null;
      }
    },
    lerUsuario(sub) {
      return lerUsuarioAdmin(url, realm, sub, env);
    },
    criarUsuario(login) {
      return criarUsuarioAdmin(url, realm, login, env);
    },
    apagarUsuario(id) {
      return apagarUsuarioAdmin(url, realm, id, env);
    },
    atualizarLogin(pedido) {
      return atualizarLoginAdmin(url, realm, pedido, env);
    },
    definirSenhaTemporaria(id, senha) {
      return definirSenhaAdmin(url, realm, id, senha, env);
    },
    lerAcoesRequeridas(id) {
      return lerAcoesAdmin(url, realm, id, env);
    },
  };
}

export function pedidoDeSenha(senha: string) {
  return { type: "password", value: senha, temporary: true as const };
}

export function rejeitaSoUsername(status: number, corpo: string): boolean {
  if (status !== 400 && status !== 409) return false;
  const texto = corpo.toLowerCase();
  const username = texto.includes("username") || texto.includes("user name");
  return username && !texto.includes("email");
}

export type UsuarioGravado = {
  username?: string;
  representacao: Record<string, unknown>;
};

export type IoLogin = {
  lerUsuario(id: string): Promise<UsuarioGravado>;
  gravarUsuario(id: string, representacao: Record<string, unknown>): Promise<void>;
  trocarPapel(id: string, anterior: string, novo: string): Promise<void>;
};

export async function aplicarAtualizacaoLogin(io: IoLogin, pedido: AtualizacaoLogin): Promise<void> {
  const atual = await io.lerUsuario(pedido.id);
  try {
    await io.gravarUsuario(pedido.id, {
      ...atual.representacao,
      email: pedido.email,
      username: pedido.username,
    });
  } catch (erro) {
    if (!(erro instanceof RejeicaoUsername)) throw erro;
    await io.gravarUsuario(pedido.id, {
      ...atual.representacao,
      email: pedido.email,
      username: atual.username ?? pedido.username,
    });
  }
  if (pedido.papelAnterior === pedido.papelNovo) return;
  try {
    await io.trocarPapel(pedido.id, pedido.papelAnterior, pedido.papelNovo);
  } catch (erro) {
    try {
      await io.gravarUsuario(pedido.id, atual.representacao);
    } catch {
      // a restauração falhou; a resposta continua sendo o 502
    }
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(502, "Não foi possível atualizar o login.");
  }
}

export function pedidoDeCriacao(login: NovoLogin) {
  return {
    username: login.username,
    email: login.email,
    enabled: true,
    emailVerified: true,
    firstName: login.nome,
    credentials: [{ type: "password", value: login.senha, temporary: true }],
    requiredActions: ["UPDATE_PASSWORD"],
  };
}

function identidadeDoPayload(sub: string, payload: JWTPayload): IdentidadeToken {
  const registro = payload as JWTPayload & {
    email?: unknown;
    name?: unknown;
    preferred_username?: unknown;
    realm_access?: unknown;
  };
  return {
    sub,
    email: texto(registro.email),
    name: texto(registro.name),
    preferredUsername: texto(registro.preferred_username),
    realmRoles: papeisDoPayload(registro.realm_access),
  };
}

function papeisDoPayload(acesso: unknown): string[] | undefined {
  if (!acesso || typeof acesso !== "object" || !("roles" in acesso)) return undefined;
  const roles = (acesso as { roles?: unknown }).roles;
  if (!Array.isArray(roles)) return undefined;
  return roles.filter((papel): papel is string => typeof papel === "string");
}

function texto(valor: unknown): string | undefined {
  return typeof valor === "string" ? valor : undefined;
}

async function lerUsuarioAdmin(
  url: string,
  realm: string,
  sub: string,
  env: NodeJS.ProcessEnv,
): Promise<UsuarioAdmin> {
  const acesso = await tokenDeAdmin(url, env);
  const usuario = (await pedirJson(
    `${url}/admin/realms/${realm}/users/${encodeURIComponent(sub)}`,
    acesso,
  )) as Record<string, unknown>;
  const papeis = (await pedirJson(
    `${url}/admin/realms/${realm}/users/${encodeURIComponent(sub)}/role-mappings/realm`,
    acesso,
  )) as { name?: unknown }[];
  return {
    email: texto(usuario.email),
    firstName: texto(usuario.firstName),
    lastName: texto(usuario.lastName),
    username: texto(usuario.username),
    realmRoles: Array.isArray(papeis)
      ? papeis.flatMap((papel) => (typeof papel?.name === "string" ? [papel.name] : []))
      : [],
  };
}

async function criarUsuarioAdmin(
  url: string,
  realm: string,
  login: NovoLogin,
  env: NodeJS.ProcessEnv,
): Promise<{ id: string }> {
  const acesso = await tokenDeAdmin(url, env);
  const resposta = await fetch(`${url}/admin/realms/${realm}/users`, {
    method: "POST",
    headers: { authorization: `Bearer ${acesso}`, "content-type": "application/json" },
    body: JSON.stringify(pedidoDeCriacao(login)),
  });
  if (!resposta.ok) {
    throw new ErroHttp(502, "Não foi possível criar o login.");
  }
  const id = resposta.headers.get("location")?.split("/").pop();
  if (!id) {
    throw new ErroHttp(502, "Não foi possível criar o login.");
  }
  try {
    const papel = (await pedirJson(
      `${url}/admin/realms/${realm}/roles/${encodeURIComponent(login.papel)}`,
      acesso,
    )) as { id?: unknown; name?: unknown };
    const atribuicao = await fetch(
      `${url}/admin/realms/${realm}/users/${encodeURIComponent(id)}/role-mappings/realm`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${acesso}`, "content-type": "application/json" },
        body: JSON.stringify([{ id: papel.id, name: papel.name ?? login.papel }]),
      },
    );
    if (!atribuicao.ok) {
      throw new ErroHttp(502, "Não foi possível criar o login.");
    }
  } catch (erro) {
    await apagarUsuarioAdmin(url, realm, id, env);
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(502, "Não foi possível criar o login.");
  }
  return { id };
}

async function apagarUsuarioAdmin(
  url: string,
  realm: string,
  id: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const acesso = await tokenDeAdmin(url, env);
  const resposta = await fetch(`${url}/admin/realms/${realm}/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${acesso}` },
  });
  if (!resposta.ok && resposta.status !== 404) {
    throw new ErroHttp(502, "Não foi possível criar o login.");
  }
}

async function atualizarLoginAdmin(
  url: string,
  realm: string,
  pedido: AtualizacaoLogin,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const acesso = await tokenDeAdmin(url, env);
  await aplicarAtualizacaoLogin(
    {
      async lerUsuario(id) {
        const usuario = (await pedirJson(
          `${url}/admin/realms/${realm}/users/${encodeURIComponent(id)}`,
          acesso,
          "Não foi possível atualizar o login.",
        )) as Record<string, unknown>;
        return { username: texto(usuario.username), representacao: usuario };
      },
      async gravarUsuario(id, representacao) {
        const resposta = await fetch(`${url}/admin/realms/${realm}/users/${encodeURIComponent(id)}`, {
          method: "PUT",
          headers: { authorization: `Bearer ${acesso}`, "content-type": "application/json" },
          body: JSON.stringify(representacao),
        });
        if (resposta.ok) return;
        const corpo = await resposta.text();
        if (rejeitaSoUsername(resposta.status, corpo)) throw new RejeicaoUsername();
        throw new ErroHttp(502, "Não foi possível atualizar o login.");
      },
      async trocarPapel(id, anterior, novo) {
        const antigo = await papelRealm(url, realm, acesso, anterior);
        const proximo = await papelRealm(url, realm, acesso, novo);
        await mapearPapel(url, realm, acesso, id, "DELETE", antigo);
        try {
          await mapearPapel(url, realm, acesso, id, "POST", proximo);
        } catch (erro) {
          try {
            await mapearPapel(url, realm, acesso, id, "POST", antigo);
          } catch {
            // o papel antigo não voltou; o usuário ainda é restaurado pelo chamador
          }
          throw erro;
        }
      },
    },
    pedido,
  );
}

async function definirSenhaAdmin(
  url: string,
  realm: string,
  id: string,
  senha: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const acesso = await tokenDeAdmin(url, env);
  const resposta = await fetch(
    `${url}/admin/realms/${realm}/users/${encodeURIComponent(id)}/reset-password`,
    {
      method: "PUT",
      headers: { authorization: `Bearer ${acesso}`, "content-type": "application/json" },
      body: JSON.stringify(pedidoDeSenha(senha)),
    },
  );
  if (!resposta.ok) {
    throw new ErroHttp(502, "Não foi possível atualizar o login.");
  }
}

async function lerAcoesAdmin(
  url: string,
  realm: string,
  id: string,
  env: NodeJS.ProcessEnv,
): Promise<string[]> {
  const acesso = await tokenDeAdmin(url, env);
  const usuario = (await pedirJson(
    `${url}/admin/realms/${realm}/users/${encodeURIComponent(id)}`,
    acesso,
  )) as { requiredActions?: unknown };
  if (!Array.isArray(usuario.requiredActions)) return [];
  return usuario.requiredActions.filter((acao): acao is string => typeof acao === "string");
}

async function papelRealm(url: string, realm: string, acesso: string, nome: string) {
  const papel = (await pedirJson(
    `${url}/admin/realms/${realm}/roles/${encodeURIComponent(nome)}`,
    acesso,
    "Não foi possível atualizar o login.",
  )) as { id?: unknown; name?: unknown };
  if (typeof papel.id !== "string") {
    throw new ErroHttp(502, "Não foi possível atualizar o login.");
  }
  return { id: papel.id, name: typeof papel.name === "string" ? papel.name : nome };
}

async function mapearPapel(
  url: string,
  realm: string,
  acesso: string,
  id: string,
  method: "POST" | "DELETE",
  papel: { id: string; name: string },
) {
  const resposta = await fetch(
    `${url}/admin/realms/${realm}/users/${encodeURIComponent(id)}/role-mappings/realm`,
    {
      method,
      headers: { authorization: `Bearer ${acesso}`, "content-type": "application/json" },
      body: JSON.stringify([papel]),
    },
  );
  if (!resposta.ok) {
    throw new ErroHttp(502, "Não foi possível atualizar o login.");
  }
}

async function tokenDeAdmin(url: string, env: NodeJS.ProcessEnv): Promise<string> {
  const corpo = new URLSearchParams({
    grant_type: "password",
    client_id: "admin-cli",
    username: env.KEYCLOAK_ADMIN ?? "",
    password: env.KEYCLOAK_ADMIN_PASSWORD ?? "",
  });
  const resposta = await fetch(`${url}/realms/master/protocol/openid-connect/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: corpo,
  });
  if (!resposta.ok) {
    throw new ErroHttp(502, "Não foi possível confirmar o login.");
  }
  const json = (await resposta.json()) as { access_token?: unknown };
  if (typeof json.access_token !== "string") {
    throw new ErroHttp(502, "Não foi possível confirmar o login.");
  }
  return json.access_token;
}

async function pedirJson(
  url: string,
  acesso: string,
  mensagem = "Não foi possível confirmar o login.",
): Promise<unknown> {
  const resposta = await fetch(url, { headers: { authorization: `Bearer ${acesso}` } });
  if (!resposta.ok) {
    throw new ErroHttp(502, mensagem);
  }
  return (await resposta.json()) as Record<string, unknown> & { name?: string }[];
}
