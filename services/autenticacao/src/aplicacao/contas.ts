import { randomUUID } from "node:crypto";
import type { Conta, Dependencias } from "../portas/repositorios";

export class ConflitoConta extends Error {}
export class ContaAusente extends Error {}
export class SenhaRepetida extends Error {}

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
  if (conta.senhaTemporaria && !temporaria) {
    if (await deps.senhas.confere(senha, conta.senhaHash)) {
      throw new SenhaRepetida("A senha nova precisa ser diferente da temporária.");
    }
  }
  await deps.repositorioContas.atualizar({
    ...conta,
    senhaHash: await deps.senhas.gerar(senha),
    senhaTemporaria: temporaria,
  });
  await deps.repositorioSessoes.apagarDaConta(id);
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
  // Só o paciente redefine por aqui. `papel` é texto livre: papel novo ou desconhecido também é recusado.
  if (conta.papel !== "cidadao") return false;
  await definirSenha(deps, conta.id, senha, false);
  return true;
}
