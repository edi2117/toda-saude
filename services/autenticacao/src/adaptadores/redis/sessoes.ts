import type { RepositorioSessoes, SessaoGravada } from "../../portas/repositorios";

const SESSAO = "sessao:";
const INDICE = "sessoes:conta:";

type ClienteRedis = {
  set(chave: string, valor: string, opcoes: { EX: number }): Promise<unknown>;
  get(chave: string): Promise<string | null>;
  del(chave: string | string[]): Promise<unknown>;
  sAdd(chave: string, membro: string): Promise<unknown>;
  sRem(chave: string, membro: string): Promise<unknown>;
  sMembers(chave: string): Promise<string[]>;
  expire(chave: string, segundos: number): Promise<unknown>;
};

export function sessoesRedis(cliente: ClienteRedis): RepositorioSessoes {
  return {
    async gravar(sessao, ttlSegundos) {
      await cliente.set(SESSAO + sessao.token, JSON.stringify(sessao), { EX: ttlSegundos });
      await cliente.sAdd(INDICE + sessao.contaId, sessao.token);
      await cliente.expire(INDICE + sessao.contaId, ttlSegundos);
    },
    async ler(token) {
      const cru = await cliente.get(SESSAO + token);
      if (!cru) return null;
      return JSON.parse(cru) as SessaoGravada;
    },
    async apagar(token) {
      const cru = await cliente.get(SESSAO + token);
      await cliente.del(SESSAO + token);
      if (!cru) return;
      const sessao = JSON.parse(cru) as SessaoGravada;
      await cliente.sRem(INDICE + sessao.contaId, token);
    },
    async apagarDaConta(contaId) {
      const tokens = await cliente.sMembers(INDICE + contaId);
      if (tokens.length > 0) {
        await cliente.del(tokens.map((token) => SESSAO + token));
      }
      await cliente.del(INDICE + contaId);
    },
  };
}
