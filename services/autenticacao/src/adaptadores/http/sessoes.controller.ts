import { Body, Controller, Delete, Get, Headers, HttpException, Inject, Post, Put } from "@nestjs/common";
import { entrar } from "../../aplicacao/entrar";
import { sair, validar } from "../../aplicacao/sessao";
import {
  redefinirPeloLogin,
  SenhaNaoConfere,
  SenhaRecusada,
  SessaoInvalida,
  trocarSenhaTemporaria,
} from "../../aplicacao/contas";
import type { Dependencias } from "../../portas/repositorios";
import { CONFIG, DEPS, responderErro, tokenDoBearer, type Configuracao } from "./comum";

@Controller("v1")
export class SessoesController {
  constructor(
    @Inject(DEPS) private readonly deps: Dependencias,
    @Inject(CONFIG) private readonly config: Configuracao,
  ) {}

  @Post("sessoes")
  async criar(@Body() corpo: { login?: unknown; senha?: unknown }) {
    const login = typeof corpo?.login === "string" ? corpo.login : "";
    const senha = typeof corpo?.senha === "string" ? corpo.senha : "";
    const sessao = login && senha ? await entrar(this.deps, login, senha) : null;
    if (!sessao) {
      throw new HttpException({ mensagem: "Login ou senha não conferem." }, 401);
    }
    return sessao;
  }

  @Get("sessoes/atual")
  async atual(@Headers("authorization") autorizacao?: string) {
    const sessao = await validar(this.deps, tokenDoBearer(autorizacao));
    if (!sessao) throw new HttpException({ mensagem: "Sessão inválida." }, 401);
    return sessao;
  }

  @Delete("sessoes/atual")
  async encerrar(@Headers("authorization") autorizacao?: string) {
    await sair(this.deps, tokenDoBearer(autorizacao));
    return { ok: true };
  }

  @Put("senha")
  async trocarSenha(
    @Headers("authorization") autorizacao: string | undefined,
    @Body() corpo: { senhaAtual?: unknown; senhaNova?: unknown },
  ) {
    const senhaAtual = typeof corpo?.senhaAtual === "string" ? corpo.senhaAtual : "";
    const senhaNova = typeof corpo?.senhaNova === "string" ? corpo.senhaNova : "";
    try {
      await trocarSenhaTemporaria(this.deps, tokenDoBearer(autorizacao), senhaAtual, senhaNova);
      return { ok: true };
    } catch (erro) {
      if (erro instanceof SessaoInvalida) throw new HttpException({ mensagem: erro.message }, 401);
      if (erro instanceof SenhaNaoConfere) throw new HttpException({ mensagem: erro.message }, 403);
      if (erro instanceof SenhaRecusada) throw new HttpException({ mensagem: erro.message }, 400);
      responderErro(erro);
    }
  }

  @Post("senha/redefinir")
  async redefinir(@Body() corpo: { login?: unknown; senha?: unknown }) {
    if (!this.config.recuperacaoDireta) {
      throw new HttpException({ mensagem: "Recuperação indisponível neste ambiente." }, 404);
    }
    const login = typeof corpo?.login === "string" ? corpo.login : "";
    const senha = typeof corpo?.senha === "string" ? corpo.senha : "";
    if (!login || senha.length < 4) {
      throw new HttpException({ mensagem: "Informe o login e uma senha de ao menos 4 caracteres." }, 400);
    }
    const ok = await redefinirPeloLogin(this.deps, login, senha);
    if (!ok) throw new HttpException({ mensagem: "Login ou senha não conferem." }, 401);
    return { ok: true };
  }
}
