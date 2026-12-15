import type { Dependencias, SessaoGravada } from "../portas/repositorios";

export async function validar(deps: Dependencias, token: string): Promise<SessaoGravada | null> {
  if (!token) return null;
  return deps.repositorioSessoes.ler(token);
}

export async function sair(deps: Dependencias, token: string): Promise<void> {
  if (!token) return;
  await deps.repositorioSessoes.apagar(token);
}
