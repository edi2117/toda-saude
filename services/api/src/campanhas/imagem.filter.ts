import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";

@Catch()
export class ImagemInvalidaFilter implements ExceptionFilter {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(erro: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const resposta = host.switchToHttp().getResponse();

    if (erro instanceof HttpException) {
      const status = erro.getStatus();
      const corpo = erro.getResponse();
      if (corpo && typeof corpo === "object" && "mensagem" in corpo) {
        httpAdapter.reply(resposta, corpo, status);
        return;
      }
      if (status === 413) {
        httpAdapter.reply(resposta, { mensagem: "A imagem aceita no máximo 5 MB." }, 400);
        return;
      }
      if (status === 400) {
        httpAdapter.reply(
          resposta,
          { mensagem: "Não foi possível ler o formulário." },
          400,
        );
        return;
      }
      httpAdapter.reply(resposta, corpo, status);
      return;
    }

    const falha = erro as { name?: string; message?: string } | null | undefined;
    Logger.error(`${falha?.name}: ${falha?.message}`);
    httpAdapter.reply(
      resposta,
      { statusCode: 500, message: "Internal server error" },
      500,
    );
  }
}
