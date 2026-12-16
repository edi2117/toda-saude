import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { PortasArquivo } from "./unidade.arquivos.ts";

const BALDE = "fotos";
const PREFIXO = "unidade/";

let cliente: S3Client | undefined;
let chaveDoCliente: string | undefined;

function exigirChaveDaUnidade(chave: string): void {
  if (!chave.startsWith(PREFIXO)) {
    throw new Error("Chave fora do prefixo unidade/.");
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

export function minioDaUnidade(): PortasArquivo {
  return {
    async guardar(entrada) {
      exigirChaveDaUnidade(entrada.chave);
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
      exigirChaveDaUnidade(entrada.chave);
      const s3 = clienteS3();
      await s3.send(new DeleteObjectCommand({ Bucket: BALDE, Key: entrada.chave }));
    },

    async obter(entrada) {
      exigirChaveDaUnidade(entrada.chave);
      return lerObjeto(entrada.chave);
    },

    async ler(entrada) {
      exigirChaveDaUnidade(entrada.chave);
      const objeto = await lerObjeto(entrada.chave);
      if (!objeto) return null;
      return { bytes: objeto.bytes };
    },
  };
}
