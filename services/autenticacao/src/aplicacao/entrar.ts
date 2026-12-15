import { VALIDADE_SEGUNDOS, type Dependencias, type SessaoGravada } from "../portas/repositorios";

export async function entrar(
  deps: Dependencias,
  login: string,
  senha: string,
): Promise<SessaoGravada | null> {
  const informado = login.trim().toLowerCase();
  const conta =
    (await deps.repositorioContas.porLogin(informado)) ??
    (await deps.repositorioContas.porEmail(informado));
  if (!conta?.ativo) return null;
  if (!(await deps.senhas.confere(senha, conta.senhaHash))) return null;

  const expiraEm = new Date(deps.relogio.agora().getTime() + VALIDADE_SEGUNDOS * 1000).toISOString();
  const sessao: SessaoGravada = {
    token: deps.tokens.novo(),
    contaId: conta.id,
    login: conta.login,
    email: conta.email,
    nome: conta.nome,
    papel: conta.papel,
    expiraEm,
  };
  await deps.repositorioSessoes.gravar(sessao, VALIDADE_SEGUNDOS);
  return sessao;
}
