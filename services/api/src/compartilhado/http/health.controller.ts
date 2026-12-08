import { Controller, Get } from "@nestjs/common";
import { connect } from "node:net";

function tcp(host: string, port: number, timeoutMs = 1500): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    const done = (ok: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

async function httpOk(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

@Controller()
export class HealthController {
  @Get("health")
  async health() {
    const postgresHost = process.env.POSTGRES_HOST ?? "postgres";
    const redisHost = process.env.REDIS_HOST ?? "redis";
    const kafkaHost = process.env.KAFKA_HOST ?? "kafka";
    const s3Endpoint = process.env.S3_ENDPOINT ?? "http://minio:9000";
    const keycloakUrl = process.env.KEYCLOAK_URL ?? "http://keycloak:8080";
    const realm = process.env.KEYCLOAK_REALM ?? "todasaude";

    const [postgres, redis, kafka, minio, keycloak] = await Promise.all([
      tcp(postgresHost, 5432),
      tcp(redisHost, 6379),
      tcp(kafkaHost, 29092),
      httpOk(`${s3Endpoint}/minio/health/live`),
      httpOk(`${keycloakUrl}/realms/${realm}`),
    ]);

    const servicos = { postgres, redis, kafka, minio, keycloak };
    return {
      servico: "api",
      ok: Object.values(servicos).every(Boolean),
      servicos,
    };
  }
}
