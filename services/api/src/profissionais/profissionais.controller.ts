import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpException,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { carregarCorpoProfissional, criarProfissional } from "./criar.ts";
import {
  atualizarProfissional,
  emitirSenhaTemporaria,
  listarProfissionais,
  obterProfissional,
} from "./profissionais.service.ts";

@Controller()
export class ProfissionaisController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
  ) {}

  @Post("profissionais")
  @HttpCode(201)
  criar(@Body() corpo: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoProfissional(__dirname);
      return criarProfissional({ autorizacao, corpo }, this.deps(), esquema);
    });
  }

  @Get("profissionais")
  listar(@Query("q") busca?: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarProfissionais(autorizacao, this.deps(), busca));
  }

  @Get("profissionais/:id")
  obter(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => obterProfissional(autorizacao, id, this.deps()));
  }

  @Patch("profissionais/:id")
  atualizar(
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoProfissional(__dirname);
      return atualizarProfissional({ autorizacao, id, corpo }, this.deps(), esquema);
    });
  }

  @Post("profissionais/:id/senha-temporaria")
  @HttpCode(200)
  senha(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => emitirSenhaTemporaria({ autorizacao, id }, this.deps()));
  }

  private deps() {
    return { pool: this.pool, portas: this.portas };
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
