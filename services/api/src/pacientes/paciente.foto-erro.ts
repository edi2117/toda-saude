import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  type ExceptionFilter,
  PayloadTooLargeException,
} from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { mensagemDeFotoPaciente } from "./paciente.foto.ts";

@Catch(PayloadTooLargeException, BadRequestException)
export class PacienteFotoErro implements ExceptionFilter {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(erro: unknown, host: ArgumentsHost): void {
    const resposta = host.switchToHttp().getResponse();
    this.adapterHost.httpAdapter.reply(resposta, { mensagem: mensagemDeFotoPaciente(erro) }, 400);
  }
}
