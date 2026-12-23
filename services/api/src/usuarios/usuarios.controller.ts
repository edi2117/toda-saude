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
  Req,
  UseGuards,
} from "@nestjs/common";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { type AtorGestao, registrarConflitoDoGestor } from "../auth/guard.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { AdminGestorGuard } from "../auth/guard-admin-gestor.ts";
import {
  criarUsuario,
  inativarUsuario,
  listarUsuarios,
} from "./usuarios.service.ts";

type PedidoUsuarios = {
  atorGestao?: AtorGestao;
  method?: string;
  path?: string;
  url?: string;
};

@UseGuards(AdminGestorGuard)
@Controller()
export class UsuariosController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Post("gestao/usuarios")
  @HttpCode(201)
  criar(
    @Req() pedido: PedidoUsuarios,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoUsuario(__dirname);
      return criarUsuario({ autorizacao, ator: pedido.atorGestao, corpo }, this.deps(), esquema);
    }, pedido);
  }

  @Get("gestao/usuarios")
  listar(@Req() pedido: PedidoUsuarios, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarUsuarios(autorizacao, this.deps(), pedido.atorGestao), pedido);
  }

  @Post("gestao/usuarios/:id/inativar")
  inativar(
    @Req() pedido: PedidoUsuarios,
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const motivo =
        corpo && typeof corpo === "object" && "motivo" in corpo
          ? String((corpo as { motivo?: unknown }).motivo ?? "")
          : "";
      return inativarUsuario(id, motivo, this.deps(), autorizacao, pedido.atorGestao);
    }, pedido);
  }

  private deps() {
    return { pool: this.pool, portas: this.portas, autenticacao: this.portas };
  }

  private async chamar<T>(acao: () => Promise<T>, pedido?: PedidoUsuarios): Promise<T> {
    try {
      return await acao();
    } catch (erro) {
      if (erro instanceof ErroHttp) {
        const mensagem =
          erro.status === 409
            ? registrarConflitoDoGestor(pedido?.atorGestao, erro.message, pedido)
            : erro.message;
        throw new HttpException({ mensagem }, erro.status);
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
