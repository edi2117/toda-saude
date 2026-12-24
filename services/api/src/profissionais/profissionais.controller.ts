import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpException,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Pool } from "pg";
import { ErroHttp } from "../auth/erro.ts";
import {
  type AtorGestao,
  exigirGestaoLocal,
  registrarConflitoDoGestor,
} from "../auth/guard.ts";
import { POOL, PORTAS, type PortasAutenticacao } from "../auth/portas.ts";
import { ARQUIVOS_PROFISSIONAL, type PortasArquivo } from "./arquivos.ts";
import { FotoErro } from "./foto-erro.ts";
import {
  type ArquivoRecebido,
  guardarFotoProfissional,
  LIMITE_FOTO,
  lerFotoProfissional,
  removerFotoProfissional,
} from "./foto.ts";
import {
  carregarCorpoProfissional,
  carregarCorpoProfissionalCriacao,
  criarProfissional,
} from "./criar.ts";
import {
  atualizarProfissional,
  emitirSenhaTemporaria,
  listarProfissionais,
  obterProfissional,
} from "./profissionais.service.ts";

type PedidoProfissional = {
  atorGestao?: AtorGestao;
  method?: string;
  path?: string;
  url?: string;
};

@Controller()
export class ProfissionaisController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(PORTAS) private readonly portas: PortasAutenticacao,
    @Inject(ARQUIVOS_PROFISSIONAL) private readonly arquivos: PortasArquivo,
  ) {}

  @Post("profissionais")
  @HttpCode(201)
  criar(
    @Req() pedido: PedidoProfissional,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const ator = await this.autenticar(pedido, autorizacao);
      const esquema = await carregarCorpoProfissionalCriacao(__dirname);
      return criarProfissional({ autorizacao, ator, corpo }, this.deps(), esquema);
    }, pedido);
  }

  @Get("profissionais")
  listar(
    @Req() pedido: PedidoProfissional,
    @Query("q") busca?: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const ator = await this.autenticar(pedido, autorizacao);
      return listarProfissionais(autorizacao, this.deps(), busca, ator);
    }, pedido);
  }

  @Get("profissionais/:id")
  obter(
    @Req() pedido: PedidoProfissional,
    @Param("id") id: string,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const ator = await this.autenticar(pedido, autorizacao);
      return obterProfissional(autorizacao, id, this.deps(), ator);
    }, pedido);
  }

  @Patch("profissionais/:id")
  atualizar(
    @Req() pedido: PedidoProfissional,
    @Param("id") id: string,
    @Body() corpo: unknown,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const ator = await this.autenticar(pedido, autorizacao);
      const esquema = await carregarCorpoProfissional(__dirname);
      return atualizarProfissional({ autorizacao, ator, id, corpo }, this.deps(), esquema);
    }, pedido);
  }

  @Post("profissionais/:id/foto")
  @HttpCode(200)
  @UseFilters(FotoErro)
  @UseInterceptors(
    FileInterceptor("foto", {
      limits: { fileSize: LIMITE_FOTO, files: 1, fields: 0, parts: 1 },
    }),
  )
  enviarFoto(
    @Req() pedido: PedidoProfissional,
    @Param("id") id: string,
    @UploadedFile() arquivo?: ArquivoRecebido,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const ator = await this.autenticar(pedido, autorizacao);
      return guardarFotoProfissional({ autorizacao, ator, id, arquivo }, this.deps(), this.arquivos);
    }, pedido);
  }

  @Delete("profissionais/:id/foto")
  @HttpCode(200)
  removerFoto(
    @Req() pedido: PedidoProfissional,
    @Param("id") id: string,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const ator = await this.autenticar(pedido, autorizacao);
      return removerFotoProfissional({ autorizacao, ator, id }, this.deps(), this.arquivos);
    }, pedido);
  }

  @Get("profissionais/:id/foto")
  async foto(
    @Req() pedido: PedidoProfissional,
    @Param("id") id: string,
    @Res() resposta: { set(cabecalhos: Record<string, string>): void; send(corpo: Buffer): void },
    @Headers("authorization") autorizacao?: string,
  ) {
    const arquivo = await this.chamar(async () => {
      const ator = await this.autenticar(pedido, autorizacao);
      return lerFotoProfissional({ autorizacao, ator, id }, this.deps(), this.arquivos);
    }, pedido);
    resposta.set({
      "Content-Type": arquivo.tipo,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    resposta.send(arquivo.bytes);
  }

  @Post("profissionais/:id/senha-temporaria")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  senha(
    @Req() pedido: PedidoProfissional,
    @Param("id") id: string,
    @Headers("authorization") autorizacao?: string,
  ) {
    return this.chamar(async () => {
      const ator = await this.autenticar(pedido, autorizacao);
      return emitirSenhaTemporaria({ autorizacao, ator, id }, this.deps());
    }, pedido);
  }

  private async autenticar(
    pedido: PedidoProfissional,
    autorizacao: string | undefined,
  ): Promise<AtorGestao> {
    const ator = await exigirGestaoLocal(autorizacao, this.deps());
    pedido.atorGestao = ator;
    return ator;
  }

  private deps() {
    return { pool: this.pool, portas: this.portas };
  }

  private async chamar<T>(acao: () => Promise<T>, pedido?: PedidoProfissional): Promise<T> {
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
