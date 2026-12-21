import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpException,
  Inject,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { AdminGestorGuard } from "../auth/guard-admin-gestor.ts";
import {
  criarUsuario,
  inativarUsuario,
  listarUsuarios,
} from "./usuarios.service.ts";

@UseGuards(AdminGestorGuard)
@Controller()
export class UsuariosController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Post("gestao/usuarios")
  @HttpCode(201)
  criar(@Body() corpo: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoUsuario(__dirname);
      return criarUsuario({ autorizacao, corpo }, this.deps(), esquema);
    });
  }

  @Get("gestao/usuarios")
  listar(@Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarUsuarios(autorizacao, this.deps()));
  }

  @Post("gestao/usuarios/:id/inativar")
  inativar(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const motivo =
        corpo && typeof corpo === "object" && "motivo" in corpo
          ? String((corpo as { motivo?: unknown }).motivo ?? "")
          : "";
      return inativarUsuario(id, motivo, this.deps());
    });
  }

  private deps() {
    return { pool: this.pool, portas: this.portas, autenticacao: this.portas };
  }

  private async chamar<T>(acao: () => Promise<T>): Promise<T> {
    try {
      return await acao();
    } catch (erro) {
      if (erro instanceof ErroHttp) {
        throw new HttpException({ mensagem: erro.message }, erro.status);
      }
      throw erro;
    }
  }
}

const importarModulo = new Function(
  "especificador",
  "return import(especificador)",
) as (especificador: string) => Promise<{ corpoUsuarioCriacao: any }>;

async function carregarCorpoUsuario(diretorio: string): Promise<any> {
  const arquivo = path.resolve(diretorio, "../../../../packages/contracts/src/usuarios.ts");
  return importarModulo(pathToFileURL(arquivo).href).then(
    (modulo) => modulo.corpoUsuarioCriacao,
  );
}