import { createClient } from "redis";

export type SessaoGravada = {
  usuarioId: string;
  pacienteId: string | null;
  papel: string;
  accessToken: string;
};

type Cliente = ReturnType<typeof createClient>;

let cliente: Cliente | undefined;
let conectando: Promise<Cliente> | undefined;

function urlDoRedis(): string {
  return process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
}

async function redis(): Promise<Cliente> {
  if (cliente?.isOpen) {
    return cliente;
  }
  if (!conectando) {
    const novo = createClient({
      url: urlDoRedis(),
      socket: {
        connectTimeout: 1000,
        reconnectStrategy: () => false,
      },
    });
    novo.on("error", () => undefined);
    conectando = novo.connect().then(() => {
      cliente = novo;
      return novo;
    }).catch((erro: unknown) => {
      conectando = undefined;
      cliente = undefined;
      throw erro;
    });
  }
  return conectando;
}

export async function gravarSessao(
  id: string,
  sessao: SessaoGravada,
  ttl: number,
): Promise<boolean> {
  const chave = `sessao:${id}`;
  try {
    const db = await redis();
    await db.set(chave, JSON.stringify(sessao), { EX: ttl });
    const conjunto = `usuario:${sessao.usuarioId}:sessoes`;
    try {
      await db.sAdd(conjunto, id);
      await db.expire(conjunto, ttl);
    } catch {
      await db.del(chave);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function lerSessao(id: string): Promise<SessaoGravada | null> {
  try {
    const db = await redis();
    const valor = await db.get(`sessao:${id}`);
    if (!valor) {
      return null;
    }
    return JSON.parse(valor) as SessaoGravada;
  } catch {
    return null;
  }
}

export async function removerSessao(id: string): Promise<void> {
  try {
    const db = await redis();
    const valor = await db.get(`sessao:${id}`);
    await db.del(`sessao:${id}`);
    if (valor) {
      const sessao = JSON.parse(valor) as SessaoGravada;
      await db.sRem(`usuario:${sessao.usuarioId}:sessoes`, id).catch(() => undefined);
    }
  } catch {
    // sem sessão no Redis, o cookie expirado já basta para o cliente
  }
}

export async function gravarJson(chave: string, valor: unknown, ttl: number): Promise<boolean> {
  try {
    const db = await redis();
    await db.set(chave, JSON.stringify(valor), { EX: ttl });
    return true;
  } catch {
    return false;
  }
}

export async function lerJson<T>(chave: string): Promise<T | null> {
  try {
    const db = await redis();
    const valor = await db.get(chave);
    if (!valor) return null;
    return JSON.parse(valor) as T;
  } catch {
    return null;
  }
}

export async function apagarChave(chave: string): Promise<void> {
  try {
    const db = await redis();
    await db.del(chave);
  } catch {
    // a chave expira sozinha pelo TTL
  }
}

export async function invalidateUserSessions(usuarioId: string): Promise<void> {
  try {
    const db = await redis();
    const key = `usuario:${usuarioId}:sessoes`;
    const sessoes = await db.sMembers(key);
    for (const sessaoId of sessoes) {
      await db.del(`sessao:${sessaoId}`);
    }
    await db.del(key);
  } catch {
  }
}
