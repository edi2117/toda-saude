import type { INestApplication } from "@nestjs/common";

export function ligarCors(app: INestApplication): void {
  app.enableCors({
    origin: [
      "http://localhost:3011",
      "http://localhost:3012",
      "http://localhost:3013",
      "http://127.0.0.1:3011",
      "http://127.0.0.1:3012",
      "http://127.0.0.1:3013",
    ],
    credentials: true,
  });
}
