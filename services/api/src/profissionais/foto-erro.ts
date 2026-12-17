import { type ArgumentsHost, BadRequestException, Catch, type ExceptionFilter, PayloadTooLargeException } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { mensagemDeFoto } from "./foto.ts";

// O Nest converte o MulterError em 413/400 antes de qualquer filtro; só esses dois tipos entram.
@Catch(PayloadTooLargeException, BadRequestException)
export class FotoErro implements ExceptionFilter {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(erro: unknown, host: ArgumentsHost): void {
    const resposta = host.switchToHttp().getResponse();
    this.adapterHost.httpAdapter.reply(resposta, { mensagem: mensagemDeFoto(erro) }, 400);
  }
}
