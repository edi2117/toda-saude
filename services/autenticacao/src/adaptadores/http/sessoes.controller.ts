import { Body, Controller, Delete, Get, Headers, HttpException, Inject, Post } from "@nestjs/common";
import { entrar } from "../../aplicacao/entrar";
import { sair, validar } from "../../aplicacao/sessao";
import { redefinirPeloLogin } from "../../aplicacao/contas";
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

  @Post("senha/redefinir")
  async redefinir(@Body() corpo: { login?: unknown; senha?: unknown }) {
    if (!this.config.recuperacaoDireta) {
      throw new HttpException({ mensagem: "Recuperação indisponível neste ambiente." }, 404);
    }
    const login = typeof corpo?.login === "string" ? corpo.login : "";
    const senha = typeof corpo?.senha === "string" ? corpo.senha : "";
    if (senha.length < 8 || senha.length > 128) {
      throw new HttpException({ mensagem: "A senha nova precisa ter de 8 a 128 caracteres." }, 400);
    }
    if (!login) {
      throw new HttpException({ mensagem: "Informe o login." }, 400);
    }
    try {
      const ok = await redefinirPeloLogin(this.deps, login, senha);
      if (!ok) throw new HttpException({ mensagem: "Login ou senha não conferem." }, 401);
      return { ok: true };
    } catch (erro) {
      responderErro(erro);
    }
  }
}
