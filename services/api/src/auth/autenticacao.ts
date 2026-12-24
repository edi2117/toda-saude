import { ErroHttp } from "./erro.ts";
import type {
  AtualizacaoLogin,
  IdentidadeToken,
  NovoLogin,
  PortasAutenticacao,
  UsuarioAdmin,
} from "./portas.ts";

type SessaoRemota = {
  contaId?: unknown;
  login?: unknown;
  email?: unknown;
  nome?: unknown;
  papel?: unknown;
};

type ContaRemota = {
  id?: unknown;
  login?: unknown;
  email?: unknown;
  nome?: unknown;
  papel?: unknown;
  senhaTemporaria?: unknown;
};

export function portasDaAutenticacao(env: NodeJS.ProcessEnv = process.env): PortasAutenticacao {
  const base = (env.AUTENTICACAO_URL ?? "http://autenticacao:4020").replace(/\/$/, "");
  const chave = env.AUTENTICACAO_CHAVE ?? "";

  return {
    async verificarToken(token) {
      try {
        const sessao = await pedir<SessaoRemota>(`${base}/v1/sessoes/atual`, {
          headers: { authorization: `Bearer ${token}` },
        });
        if (!sessao || typeof sessao.contaId !== "string") return null;
        return identidade(sessao);
      } catch {
        return null;
      }
    },
    async lerUsuario(sub, prazoMs) {
      const conta = await pedir<ContaRemota>(
        `${base}/v1/contas/${sub}`,
        { headers: { "x-chave-interna": chave } },
        prazoMs,
      );
      if (!conta) throw new ErroHttp(502, "Não foi possível confirmar o login.");
      return admin(conta);
    },
    async criarUsuario(login) {
      const criado = await enviar<{ id?: unknown }>(`${base}/v1/contas`, "POST", chave, {
        login: login.username,
        email: login.email,
        nome: login.nome,
        papel: login.papel,
        senha: login.senha,
        temporaria: true,
      });
      if (!criado || typeof criado.id !== "string") {
        throw new ErroHttp(502, "Não foi possível criar o login.");
      }
      return { id: criado.id };
    },
    async apagarUsuario(id) {
      await enviar(`${base}/v1/contas/${id}`, "DELETE", chave, undefined);
    },
    async atualizarLogin(pedido) {
      await enviar(`${base}/v1/contas/${pedido.id}`, "PATCH", chave, {
        email: pedido.email,
        login: pedido.username,
        papel: pedido.papelNovo,
      });
    },
    async definirSenhaTemporaria(id, senha) {
      await enviar(`${base}/v1/contas/${id}/senha`, "PUT", chave, { senha, temporaria: true });
    },
    async definirSenhaDefinitiva(id, senha, prazoMs) {
      let resposta: Response;
      try {
        resposta = await fetch(`${base}/v1/contas/${encodeURIComponent(id)}/senha`, {
          method: "PUT",
          headers: {
            "content-type": "application/json",
            "x-chave-interna": chave,
          },
          body: JSON.stringify({ senha, temporaria: false }),
          ...(prazoMs === undefined ? {} : { signal: AbortSignal.timeout(prazoMs) }),
        });
      } catch {
        throw new ErroHttp(502, "Não foi possível atualizar a senha.");
      }
      if (resposta.status === 400) {
        const json = (await resposta.json().catch(() => null)) as {
          codigo?: unknown;
          mensagem?: unknown;
        } | null;
        if (json?.codigo === "senha_repetida") {
          throw new ErroHttp(
            400,
            typeof json.mensagem === "string"
              ? json.mensagem
              : "A senha nova precisa ser diferente da temporária.",
          );
        }
      }
      if (!resposta.ok) {
        throw new ErroHttp(502, "Não foi possível atualizar a senha.");
      }
    },
    async lerAcoesRequeridas(id) {
      const conta = await pedir<ContaRemota>(`${base}/v1/contas/${id}`, {
        headers: { "x-chave-interna": chave },
      });
      if (!conta) throw new ErroHttp(502, "Não foi possível confirmar o login.");
      return conta.senhaTemporaria === true ? ["UPDATE_PASSWORD"] : [];
    },
  };
}

function identidade(sessao: SessaoRemota): IdentidadeToken {
  return {
    sub: String(sessao.contaId),
    email: typeof sessao.email === "string" ? sessao.email : undefined,
    name: typeof sessao.nome === "string" ? sessao.nome : undefined,
    preferredUsername: typeof sessao.login === "string" ? sessao.login : undefined,
    papeis: typeof sessao.papel === "string" ? [sessao.papel] : [],
  };
}

function admin(conta: ContaRemota): UsuarioAdmin {
  const nome = typeof conta.nome === "string" ? conta.nome : "";
  return {
    email: typeof conta.email === "string" ? conta.email : undefined,
    username: typeof conta.login === "string" ? conta.login : undefined,
    nome,
    papeis: typeof conta.papel === "string" ? [conta.papel] : [],
    senhaTemporaria: conta.senhaTemporaria === true,
  };
}

async function pedir<T>(url: string, init: RequestInit, prazoMs?: number): Promise<T | null> {
  let resposta: Response;
  try {
    resposta = await fetch(
      url,
      prazoMs === undefined ? init : { ...init, signal: AbortSignal.timeout(prazoMs) },
    );
  } catch {
    throw new ErroHttp(502, "Não foi possível confirmar o login.");
  }
  if (resposta.status === 401 || resposta.status === 404) return null;
  if (!resposta.ok) throw new ErroHttp(502, "Não foi possível confirmar o login.");
  if (prazoMs === undefined) return (await resposta.json()) as T;
  try {
    return (await resposta.json()) as T;
  } catch {
    throw new ErroHttp(502, "Não foi possível confirmar o login.");
  }
}

async function enviar<T>(url: string, method: string, chave: string, corpo: unknown): Promise<T | null> {
  let resposta: Response;
  try {
    resposta = await fetch(url, {
      method,
      headers: {
        "content-type": "application/json",
        "x-chave-interna": chave,
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroHttp(502, "Não foi possível criar o login.");
  }
  if (resposta.status === 409) {
    const json = (await resposta.json().catch(() => null)) as { mensagem?: unknown } | null;
    const mensagem = typeof json?.mensagem === "string" ? json.mensagem : "Login já cadastrado.";
    throw new ErroHttp(409, mensagem);
  }
  if (resposta.status === 404) throw new ErroHttp(404, "Conta não encontrada.");
  if (!resposta.ok) throw new ErroHttp(502, "Não foi possível criar o login.");
  if (resposta.status === 204) return null;
  const texto = await resposta.text();
  return texto ? (JSON.parse(texto) as T) : null;
}
