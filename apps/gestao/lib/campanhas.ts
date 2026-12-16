export type SituacaoCampanha = "em_andamento" | "agendada" | "encerrada";

type Periodo = { inicio: string; fim: string };

export const ROTULO_SITUACAO: Record<SituacaoCampanha, string> = {
  em_andamento: "Em andamento",
  agendada: "Agendada",
  encerrada: "Encerrada",
};

const ORDEM_SITUACAO: Record<SituacaoCampanha, number> = {
  em_andamento: 0,
  agendada: 1,
  encerrada: 2,
};

export function dataBr(valor: string) {
  return valor.split("-").reverse().join("/");
}

export function hojeIso(agora = new Date()) {
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

// As datas são dias inteiros (AAAA-MM-DD) e o fim conta como último dia da campanha.
export function situacaoDaCampanha(campanha: Periodo, hoje: string): SituacaoCampanha {
  if (hoje < campanha.inicio) return "agendada";
  if (hoje > campanha.fim) return "encerrada";
  return "em_andamento";
}

export function ordenarCampanhas<T extends Periodo & { titulo: string }>(campanhas: T[], hoje: string): T[] {
  return [...campanhas].sort((a, b) => {
    const porSituacao =
      ORDEM_SITUACAO[situacaoDaCampanha(a, hoje)] - ORDEM_SITUACAO[situacaoDaCampanha(b, hoje)];
    if (porSituacao !== 0) return porSituacao;
    // Em andamento e agendadas: a que começa primeiro vem antes. Encerradas: a mais recente primeiro.
    const porInicio = a.inicio.localeCompare(b.inicio);
    if (porInicio !== 0) return situacaoDaCampanha(a, hoje) === "encerrada" ? -porInicio : porInicio;
    return a.titulo.localeCompare(b.titulo, "pt-BR");
  });
}

function semAcento(texto: string) {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function filtrarCampanhas<T extends { titulo: string; subtitulo: string }>(campanhas: T[], termo: string): T[] {
  const busca = semAcento(termo.trim());
  if (!busca) return campanhas;
  return campanhas.filter((campanha) => semAcento(`${campanha.titulo} ${campanha.subtitulo}`).includes(busca));
}

export function intervaloValido(de: string, ate: string) {
  return !(de && ate && de > ate);
}

// As datas são AAAA-MM-DD (valor do input date e formato da API), então comparam como texto.
export function filtrarPorPeriodo<T extends { inicio: string; fim: string }>(
  campanhas: T[],
  de: string,
  ate: string,
): T[] {
  if (!intervaloValido(de, ate)) return campanhas;
  return campanhas.filter((campanha) => (!de || campanha.fim >= de) && (!ate || campanha.inicio <= ate));
}
