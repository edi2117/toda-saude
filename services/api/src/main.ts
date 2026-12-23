import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { portasDaAutenticacao } from "./auth/autenticacao.ts";
import { AppModule } from "./app.module.ts";
import { minioDaCampanha } from "./campanhas/minio.ts";
import { minioDoCliente } from "./clientes/minio.ts";
import { minioDoPaciente } from "./pacientes/minio.ts";
import { minioDoProfissional } from "./profissionais/minio.ts";
import { minioDaUnidade } from "./unidades/minio.ts";
import { ligarCors } from "./cors.ts";
import { criarPool } from "./db/pool.ts";
import { migrar } from "./db/migrate.ts";

async function bootstrap() {
  const pool = criarPool();
  try {
    await migrar(pool);
    const app = await NestFactory.create(
      AppModule.register({
        pool,
        portas: portasDaAutenticacao(),
        arquivos: minioDaCampanha(),
        arquivosUnidade: minioDaUnidade(),
        arquivosProfissional: minioDoProfissional(),
        arquivosPaciente: minioDoPaciente(),
        arquivosCliente: minioDoCliente(),
      }),
    );
    ligarCors(app);
    await app.listen(Number(process.env.PORT ?? 4010), "0.0.0.0");
  } catch (erro) {
    await pool.end();
    throw erro;
  }
}

bootstrap();
