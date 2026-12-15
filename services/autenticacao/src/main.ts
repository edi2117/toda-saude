import "reflect-metadata";
import { randomBytes } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { PrismaClient } from "@prisma/client";
import { createClient } from "redis";
import { senhasScrypt } from "./adaptadores/cripto/scrypt";
import { contasPrisma } from "./adaptadores/prisma/contas";
import { semearGestao } from "./adaptadores/prisma/semear";
import { sessoesRedis } from "./adaptadores/redis/sessoes";
import { AppModule } from "./app.module";

function origemLocal(
  origem: string | undefined,
  responder: (erro: Error | null, permitir?: boolean) => void,
) {
  if (!origem) {
    responder(null, true);
    return;
  }
  let hostname = "";
  try {
    hostname = new URL(origem).hostname;
  } catch {
    responder(null, false);
    return;
  }
  const local =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]";
  responder(null, local);
}

async function bootstrap() {
  const prisma = new PrismaClient();
  const redis = createClient({ url: process.env.REDIS_URL ?? "redis://127.0.0.1:6379" });
  await prisma.$connect();
  await redis.connect();
  await prisma.$executeRawUnsafe(`
    create table if not exists autenticacao_conta (
      id text primary key,
      login text not null unique,
      email text not null unique,
      nome text not null,
      senha_hash text not null,
      papel text not null,
      ativo boolean not null default true,
      senha_temporaria boolean not null default false,
      criado_em timestamptz not null default now()
    )
  `);
  await semearGestao(prisma, senhasScrypt);

  const app = await NestFactory.create(
    AppModule.register({
      deps: {
        repositorioContas: contasPrisma(prisma),
        repositorioSessoes: sessoesRedis(redis),
        senhas: senhasScrypt,
        relogio: { agora: () => new Date() },
        tokens: { novo: () => randomBytes(32).toString("base64url") },
      },
      config: {
        chaveInterna: process.env.AUTENTICACAO_CHAVE ?? "",
        recuperacaoDireta: process.env.RECUPERACAO_DIRETA === "true",
      },
    }),
  );
  app.use((_req: unknown, res: { setHeader: (nome: string, valor: string) => void }, next: () => void) => {
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    next();
  });
  app.enableCors({ origin: origemLocal });
  await app.listen(Number(process.env.PORT ?? 4020), "0.0.0.0");
}

bootstrap();
