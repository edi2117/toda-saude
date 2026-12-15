import type { PrismaClient } from "@prisma/client";
import type { Conta, RepositorioContas } from "../../portas/repositorios";

type Linha = {
  id: string;
  login: string;
  email: string;
  nome: string;
  senhaHash: string;
  papel: string;
  ativo: boolean;
  senhaTemporaria: boolean;
};

function paraConta(linha: Linha): Conta {
  return {
    id: linha.id,
    login: linha.login,
    email: linha.email,
    nome: linha.nome,
    papel: linha.papel,
    senhaHash: linha.senhaHash,
    ativo: linha.ativo,
    senhaTemporaria: linha.senhaTemporaria,
  };
}

export function contasPrisma(prisma: PrismaClient): RepositorioContas {
  return {
    async porLogin(login) {
      const linha = await prisma.conta.findUnique({ where: { login } });
      return linha ? paraConta(linha) : null;
    },
    async porEmail(email) {
      const linha = await prisma.conta.findUnique({ where: { email } });
      return linha ? paraConta(linha) : null;
    },
    async porId(id) {
      const linha = await prisma.conta.findUnique({ where: { id } });
      return linha ? paraConta(linha) : null;
    },
    async criar(conta) {
      await prisma.conta.create({ data: conta });
    },
    async atualizar(conta) {
      await prisma.conta.update({ where: { id: conta.id }, data: conta });
    },
    async apagar(id) {
      await prisma.conta.delete({ where: { id } }).catch(() => undefined);
    },
  };
}
