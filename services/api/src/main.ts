import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { portasDoAmbiente } from "./auth/keycloak.ts";
import { AppModule } from "./app.module.ts";
import { minioDaCampanha } from "./campanhas/minio.ts";
import { criarPool } from "./db/pool.ts";
import { migrar } from "./db/migrate.ts";

async function bootstrap() {
  const pool = criarPool();
  try {
    await migrar(pool);
    const app = await NestFactory.create(
      AppModule.register({ pool, portas: portasDoAmbiente(), arquivos: minioDaCampanha() }),
    );
    app.enableCors({
      origin: [
        "http://localhost:3011",
        "http://localhost:3012",
        "http://localhost:3013",
      ],
    });
    await app.listen(Number(process.env.PORT ?? 4010), "0.0.0.0");
  } catch (erro) {
    await pool.end();
    throw erro;
  }
}

bootstrap();
