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
} from "@nestjs/common";
import path from "node:path";
import type { Pool } from "pg";
import type { Dependencias } from "../../../compartilhado/dependencias.ts";
import { ErroHttp } from "../../../compartilhado/erro.ts";
import { usuariosPg } from "../../../identidade/adaptadores/persistencia/usuarios.ts";
import { POOL, PORTAS, type PortasKeycloak } from "../../../identidade/dominio/portas.ts";
import { carregarCorpoProfissional, criarProfissional } from "../../aplicacao/criar.ts";
import {
  atualizarProfissional,
  emitirSenhaTemporaria,
  listarProfissionais,
  obterProfissional,
} from "../../aplicacao/profissionais.ts";
import { profissionaisPg } from "../persistencia/pg.ts";

@Controller()
export class ProfissionaisController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasKeycloak,
  ) {}

  @Post("profissionais")
  @HttpCode(201)
  criar(@Body() corpo: unknown, @Headers("authorization") autorizacao?: string) {
    return this.chamar(async () => {
      const esquema = await carregarCorpoProfissional(diretorioDoModulo());
      return criarProfissional({ autorizacao, corpo }, this.deps(), esquema);
    });
  }

  @Get("profissionais")
  listar(@Headers("authorization") autorizacao?: string) {
    return this.chamar(() => listarProfissionais(autorizacao, this.deps()));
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
      const esquema = await carregarCorpoProfissional(diretorioDoModulo());
      return atualizarProfissional({ autorizacao, id, corpo }, this.deps(), esquema);
    });
  }

  @Post("profissionais/:id/senha-temporaria")
  @HttpCode(200)
  senha(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
    return this.chamar(() => emitirSenhaTemporaria({ autorizacao, id }, this.deps()));
  }

  private deps(): Dependencias {
    return {
      usuarios: usuariosPg(this.pool),
      profissionais: profissionaisPg(this.pool),
      portas: this.portas,
    };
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

function diretorioDoModulo(): string {
  return path.resolve(__dirname, "../..");
}
