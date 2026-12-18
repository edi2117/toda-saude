import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { PortasArquivo } from "./arquivos.ts";

const BALDE = "fotos";
const PREFIXO = "campanha/";

let cliente: S3Client | undefined;
let chaveDoCliente: string | undefined;

function exigirChaveDaCampanha(chave: string): void {
  if (!chave.startsWith(PREFIXO)) {
    throw new Error("Chave fora do prefixo campanha/.");
  }
}

function clienteS3(): S3Client {
  const endpoint = process.env.S3_ENDPOINT;
  const accessKeyId = process.env.S3_ACCESS_KEY;
  const secretAccessKey = process.env.S3_SECRET_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error("Ambiente do S3 incompleto.");
  }
  const chave = `${endpoint}\n${accessKeyId}\n${secretAccessKey}`;
  if (cliente && chaveDoCliente === chave) return cliente;
  cliente = new S3Client({
    region: "us-east-1",
    forcePathStyle: true,
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 1,
    requestHandler: {
      connectionTimeout: 2_000,
      requestTimeout: 15_000,
      throwOnRequestTimeout: true,
    },
  });
  chaveDoCliente = chave;
  return cliente;
}

async function lerObjeto(chave: string): Promise<{ bytes: Buffer; tipo: string } | null> {
  const s3 = clienteS3();
  const resposta = await s3.send(
    new GetObjectCommand({ Bucket: BALDE, Key: chave }),
  );
  const corpo = resposta.Body as unknown as AsyncIterable<Buffer>;
  const chunks: Buffer[] = [];
  for await (const chunk of corpo) {
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const tipo = (resposta.ContentType as string) ?? "application/octet-stream";
  return { bytes, tipo };
}

export function minioDaCampanha(): PortasArquivo {
  return {
    async guardar(entrada) {
      exigirChaveDaCampanha(entrada.chave);
      const s3 = clienteS3();
      await s3.send(
        new PutObjectCommand({
          Bucket: BALDE,
          Key: entrada.chave,
          Body: entrada.bytes,
          ContentType: entrada.tipo,
        }),
      );
    },

    async apagar(entrada) {
      exigirChaveDaCampanha(entrada.chave);
      const s3 = clienteS3();
      await s3.send(new DeleteObjectCommand({ Bucket: BALDE, Key: entrada.chave }));
    },

    async ler(entrada) {
      exigirChaveDaCampanha(entrada.chave);
      const s3 = clienteS3();
      try {
        const resposta = await s3.send(new GetObjectCommand({ Bucket: BALDE, Key: entrada.chave }));
        if (!resposta.Body) return null;
        return { bytes: Buffer.from(await resposta.Body.transformToByteArray()) };
      } catch (erro) {
        const falha = erro as { name?: string; $metadata?: { httpStatusCode?: number } };
        if (falha.name === "NoSuchKey" || falha.$metadata?.httpStatusCode === 404) return null;
        throw erro;
      }
    },

    async obter(entrada) {
      exigirChaveDaCampanha(entrada.chave);
      return lerObjeto(entrada.chave);
    },
  };
}
