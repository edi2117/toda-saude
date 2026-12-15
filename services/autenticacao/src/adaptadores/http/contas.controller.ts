import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpException,
  Inject,
  Param,
  Patch,
  Post,
  Put,
} from "@nestjs/common";
import {
  apagarConta,
  atualizarConta,
  criarConta,
  definirSenha,
  lerConta,
} from "../../aplicacao/contas";
import type { Dependencias } from "../../portas/repositorios";
import { chaveConfere, CONFIG, DEPS, responderErro, type Configuracao } from "./comum";

@Controller("v1/contas")
export class ContasController {
  constructor(
    @Inject(DEPS) private readonly deps: Dependencias,
    @Inject(CONFIG) private readonly config: Configuracao,
  ) {}

  @Post()
  async criar(
    @Headers("x-chave-interna") chave: string | undefined,
    @Body() corpo: { login?: string; email?: string; nome?: string; papel?: string; senha?: string; temporaria?: boolean },
  ) {
    this.exigirChave(chave);
    if (!corpo?.login || !corpo.email || !corpo.nome || !corpo.papel || !corpo.senha) {
      throw new HttpException({ mensagem: "Conta incompleta." }, 400);
    }
    try {
      const conta = await criarConta(this.deps, {
        login: corpo.login,
        email: corpo.email,
        nome: corpo.nome,
        papel: corpo.papel,
        senha: corpo.senha,
        temporaria: corpo.temporaria === true,
      });
      return { id: conta.id };
    } catch (erro) {
      responderErro(erro);
    }
  }

  @Get(":id")
  async ler(@Headers("x-chave-interna") chave: string | undefined, @Param("id") id: string) {
    this.exigirChave(chave);
    const conta = await lerConta(this.deps, id);
    if (!conta) throw new HttpException({ mensagem: "Conta não encontrada." }, 404);
    return {
      id: conta.id,
      login: conta.login,
      email: conta.email,
      nome: conta.nome,
      papel: conta.papel,
      ativo: conta.ativo,
      senhaTemporaria: conta.senhaTemporaria,
    };
  }

  @Patch(":id")
  async atualizar(
    @Headers("x-chave-interna") chave: string | undefined,
    @Param("id") id: string,
    @Body() corpo: { email?: string; login?: string; papel?: string },
  ) {
    this.exigirChave(chave);
    if (!corpo?.email || !corpo.login || !corpo.papel) {
      throw new HttpException({ mensagem: "Conta incompleta." }, 400);
    }
    try {
      await atualizarConta(this.deps, id, { email: corpo.email, login: corpo.login, papel: corpo.papel });
      return { ok: true };
    } catch (erro) {
      responderErro(erro);
    }
  }

  @Put(":id/senha")
  async senha(
    @Headers("x-chave-interna") chave: string | undefined,
    @Param("id") id: string,
    @Body() corpo: { senha?: string; temporaria?: boolean },
  ) {
    this.exigirChave(chave);
    if (!corpo?.senha) throw new HttpException({ mensagem: "Senha ausente." }, 400);
    try {
      await definirSenha(this.deps, id, corpo.senha, corpo.temporaria === true);
      return { ok: true };
    } catch (erro) {
      responderErro(erro);
    }
  }

  @Delete(":id")
  async apagar(@Headers("x-chave-interna") chave: string | undefined, @Param("id") id: string) {
    this.exigirChave(chave);
    await apagarConta(this.deps, id);
    return { ok: true };
  }

  private exigirChave(chave: string | undefined) {
    if (!chaveConfere(chave, this.config.chaveInterna)) {
      throw new HttpException({ mensagem: "Sessão inválida." }, 401);
    }
  }
}
