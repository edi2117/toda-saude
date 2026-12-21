import { randomBytes } from "node:crypto";
import type { ChildProcess } from "node:child_process";
import { Client } from "pg";

const NOME = /^[a-z][a-z0-9_]*$/;

export function urlDoServidor(): string {
  return (
    process.env.DATABASE_URL ?? "postgresql://todasaude:todasaude@postgres:5432/todasaude"
  ).replace("@postgres:", "@127.0.0.1:");
}

function urlComBanco(nome: string): string {
  const url = new URL(urlDoServidor());
  url.pathname = `/${nome}`;
  return url.toString();
}

function conferirNome(nome: string): void {
  if (!NOME.test(nome) || nome === "todasaude") {
    throw new Error("Nome de banco descartável inválido.");
  }
}

async function noServidor(trabalho: (cliente: Client) => Promise<void>): Promise<void> {
  const cliente = new Client({ connectionString: urlDoServidor() });
  await cliente.connect();
  try {
    await trabalho(cliente);
  } finally {
    await cliente.end();
  }
}

async function esperarSaida(processo: ChildProcess): Promise<void> {
  if (processo.exitCode !== null || processo.signalCode !== null) return;
  await new Promise<void>((resolve, reject) => {
    const prazo = setTimeout(() => {
      reject(new Error("O processo da API não encerrou antes de apagar o banco."));
    }, 15_000);
    processo.once("exit", () => {
      clearTimeout(prazo);
      resolve();
    });
  });
}

export async function abrirBancoDescartavel(
  prefixo: string,
  sufixo = randomBytes(4).toString("hex"),
): Promise<{
  nome: string;
  url: string;
  apagar: (processo?: ChildProcess) => Promise<void>;
}> {
  const nome = `${prefixo}${sufixo}`;
  conferirNome(nome);
  await noServidor(async (cliente) => {
    await cliente.query(`drop database if exists ${nome}`);
    await cliente.query(`create database ${nome}`);
  });
  return {
    nome,
    url: urlComBanco(nome),
    async apagar(processo?: ChildProcess) {
      if (processo) await esperarSaida(processo);
      await noServidor(async (cliente) => {
        await cliente.query(
          "select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()",
          [nome],
        );
        await cliente.query(`drop database if exists ${nome}`);
      });
    },
  };
}
