import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { portasDoAmbiente } from "./identidade/adaptadores/keycloak/keycloak.ts";
import { AppModule } from "./app.module.ts";
import { criarPool } from "./compartilhado/db/pool.ts";
import { migrar } from "./compartilhado/db/migrate.ts";

async function bootstrap() {
  const pool = criarPool();
  try {
    await migrar(pool);
    const app = await NestFactory.create(
      AppModule.register({ pool, portas: portasDoAmbiente() }),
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
