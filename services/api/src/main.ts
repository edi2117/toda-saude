import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { ligarCors } from "./cors";
import { migrar } from "./db/migrar";

async function bootstrap() {
  await migrar();
  const app = await NestFactory.create(AppModule);
  ligarCors(app);
  await app.listen(Number(process.env.PORT ?? 4010), "0.0.0.0");
}

bootstrap();
