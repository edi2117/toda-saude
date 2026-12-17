import { randomUUID } from "node:crypto";
import type { Conta, Dependencias } from "../portas/repositorios";
import { validar } from "./sessao";

const SENHA_MINIMA = 8;
const SENHA_MAXIMA = 128;

export class ConflitoConta extends Error {}
export class ContaAusente extends Error {}
export class SessaoInvalida extends Error {}
export class SenhaNaoConfere extends Error {}
export class SenhaRecusada extends Error {}

export type NovaConta = {
  login: string;
  email: string;
  nome: string;
  papel: string;
  senha: string;
  temporaria?: boolean;
};

export async function criarConta(deps: Dependencias, pedido: NovaConta): Promise<Conta> {
  const login = pedido.login.trim().toLowerCase();
  const email = pedido.email.trim().toLowerCase();
  if (await deps.repositorioContas.porLogin(login)) {
    throw new ConflitoConta("Login já cadastrado.");
  }
  if (await deps.repositorioContas.porEmail(email)) {
    throw new ConflitoConta("E-mail já cadastrado.");
  }
  const conta: Conta = {
    id: randomUUID(),
    login,
    email,
    nome: pedido.nome.trim(),
    papel: pedido.papel,
    senhaHash: await deps.senhas.gerar(pedido.senha),
    ativo: true,
    senhaTemporaria: pedido.temporaria === true,
  };
  await deps.repositorioContas.criar(conta);
  return conta;
}

export async function definirSenha(
  deps: Dependencias,
  id: string,
  senha: string,
  temporaria: boolean,
): Promise<void> {
  const conta = await deps.repositorioContas.porId(id);
  if (!conta) throw new ContaAusente("Conta não encontrada.");
  await deps.repositorioContas.atualizar({
    ...conta,
    senhaHash: await deps.senhas.gerar(senha),
    senhaTemporaria: temporaria,
  });
  await deps.repositorioSessoes.apagarDaConta(id);
}

export async function trocarSenhaTemporaria(
  deps: Dependencias,
  token: string,
  senhaAtual: string,
  senhaNova: string,
): Promise<void> {
  const sessao = await validar(deps, token);
  const conta = sessao ? await deps.repositorioContas.porId(sessao.contaId) : null;
  if (!conta?.ativo) throw new SessaoInvalida("Sessão inválida.");
  if (!conta.senhaTemporaria) throw new ConflitoConta("A senha desta conta já foi definida.");
  if (!(await deps.senhas.confere(senhaAtual, conta.senhaHash))) {
    throw new SenhaNaoConfere("A senha atual não confere.");
  }
  if (senhaNova.length < SENHA_MINIMA || senhaNova.length > SENHA_MAXIMA) {
    throw new SenhaRecusada("A senha nova precisa ter de 8 a 128 caracteres.");
  }
  if (senhaNova === senhaAtual) throw new SenhaRecusada("Escolha uma senha diferente da atual.");
  await definirSenha(deps, conta.id, senhaNova, false);
}

export async function lerConta(deps: Dependencias, id: string): Promise<Conta | null> {
  return deps.repositorioContas.porId(id);
}

export async function atualizarConta(
  deps: Dependencias,
  id: string,
  campos: { email: string; login: string; papel: string },
): Promise<void> {
  const conta = await deps.repositorioContas.porId(id);
  if (!conta) throw new ContaAusente("Conta não encontrada.");
  const login = campos.login.trim().toLowerCase();
  const email = campos.email.trim().toLowerCase();
  const outroLogin = await deps.repositorioContas.porLogin(login);
  if (outroLogin && outroLogin.id !== id) throw new ConflitoConta("Login já cadastrado.");
  const outroEmail = await deps.repositorioContas.porEmail(email);
  if (outroEmail && outroEmail.id !== id) throw new ConflitoConta("E-mail já cadastrado.");
  await deps.repositorioContas.atualizar({ ...conta, login, email, papel: campos.papel });
}

export async function apagarConta(deps: Dependencias, id: string): Promise<void> {
  await deps.repositorioSessoes.apagarDaConta(id);
  await deps.repositorioContas.apagar(id);
}

export async function redefinirPeloLogin(
  deps: Dependencias,
  login: string,
  senha: string,
): Promise<boolean> {
  const conta = await deps.repositorioContas.porLogin(login.trim().toLowerCase());
  if (!conta) return false;
  await definirSenha(deps, conta.id, senha, false);
  return true;
}
