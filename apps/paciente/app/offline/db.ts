import type { FichaPaciente } from "../ficha";

const DB_NOME = "todasaude-paciente";
const DB_VERSAO = 1;
const CHAVE_PERFIL = "atual";
let abertura: Promise<IDBDatabase> | null = null;

export type PerfilCache = {
  ficha: FichaPaciente;
  sincronizadoEm: string;
};

export type ItemFilaSync = {
  id?: number;
  tipo: string;
  payload: unknown;
  criadoEm: string;
  tentativas: number;
  proximoEnvio: string;
  idempotencyKey: string;
};

function abrirBanco(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB indisponível neste navegador."));
  }
  if (!abertura) {
    abertura = new Promise((resolve, reject) => {
      const pedido = indexedDB.open(DB_NOME, DB_VERSAO);
      pedido.onupgradeneeded = () => {
        const banco = pedido.result;
        if (!banco.objectStoreNames.contains("perfil")) {
          banco.createObjectStore("perfil");
        }
        if (!banco.objectStoreNames.contains("fila_sync")) {
          banco.createObjectStore("fila_sync", { keyPath: "id", autoIncrement: true });
        }
        if (!banco.objectStoreNames.contains("meta")) {
          banco.createObjectStore("meta");
        }
      };
      pedido.onsuccess = () => resolve(pedido.result);
      pedido.onerror = () => {
        abertura = null;
        reject(pedido.error ?? new Error("Não foi possível abrir o armazenamento local."));
      };
      pedido.onblocked = () => {
        abertura = null;
        reject(new Error("Armazenamento local bloqueado por outra aba."));
      };
    });
  }
  return abertura;
}

function concluirTransacao(transacao: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transacao.oncomplete = () => resolve();
    transacao.onerror = () => reject(transacao.error ?? new Error("Falha no armazenamento local."));
    transacao.onabort = () => reject(transacao.error ?? new Error("Operação local cancelada."));
  });
}

export async function lerPerfil(): Promise<PerfilCache | null> {
  const banco = await abrirBanco();
  return new Promise((resolve, reject) => {
    const transacao = banco.transaction("perfil", "readonly");
    const pedido = transacao.objectStore("perfil").get(CHAVE_PERFIL);
    pedido.onsuccess = () => resolve((pedido.result as PerfilCache | undefined) ?? null);
    pedido.onerror = () => reject(pedido.error ?? new Error("Não foi possível ler os dados locais."));
  });
}

export async function gravarPerfil(perfil: PerfilCache): Promise<void> {
  const banco = await abrirBanco();
  const transacao = banco.transaction("perfil", "readwrite");
  transacao.objectStore("perfil").put(perfil, CHAVE_PERFIL);
  await concluirTransacao(transacao);
}

export async function limparDadosLocais(): Promise<void> {
  const banco = await abrirBanco();
  const lojas = ["perfil", "fila_sync", "meta"].filter((nome) => banco.objectStoreNames.contains(nome));
  if (lojas.length === 0) return;
  const transacao = banco.transaction(lojas, "readwrite");
  for (const loja of lojas) {
    transacao.objectStore(loja).clear();
  }
  await concluirTransacao(transacao);
}

export async function enfileirarAlteracao(tipo: string, payload: unknown): Promise<number> {
  const banco = await abrirBanco();
  const transacao = banco.transaction("fila_sync", "readwrite");
  const agora = new Date();
  const item: ItemFilaSync = {
    tipo,
    payload,
    criadoEm: agora.toISOString(),
    tentativas: 0,
    proximoEnvio: agora.toISOString(),
    idempotencyKey:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  };
  const pedido = transacao.objectStore("fila_sync").add(item);
  const chave = await new Promise<number>((resolve, reject) => {
    pedido.onsuccess = () => resolve(Number(pedido.result));
    pedido.onerror = () => reject(pedido.error ?? new Error("Não foi possível enfileirar a alteração."));
  });
  await concluirTransacao(transacao);
  return chave;
}

export async function lerFilaSync(): Promise<ItemFilaSync[]> {
  const banco = await abrirBanco();
  return new Promise((resolve, reject) => {
    const transacao = banco.transaction("fila_sync", "readonly");
    const pedido = transacao.objectStore("fila_sync").getAll();
    pedido.onsuccess = () => resolve(pedido.result as ItemFilaSync[]);
    pedido.onerror = () => reject(pedido.error ?? new Error("Não foi possível ler a fila local."));
  });
}

export async function removerDaFila(id: number): Promise<void> {
  const banco = await abrirBanco();
  const transacao = banco.transaction("fila_sync", "readwrite");
  transacao.objectStore("fila_sync").delete(id);
  await concluirTransacao(transacao);
}
