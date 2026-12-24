export const CHAVE_TOKEN = "todasaude.atendimento.token";
export const CHAVE_USUARIO = "todasaude.atendimento.usuario";

export const PAPEIS_CLINICOS = ["medicina", "enfermagem", "odontologia", "apoio"] as const;
export type PapelClinico = (typeof PAPEIS_CLINICOS)[number];

export type UsuarioAtendimento = {
  nome: string;
  email: string;
  papel: PapelClinico;
  situacao: "ativo" | "convite_pendente";
  primeiraSenha: boolean;
};

export type RespostaValidar = { status: number; corpo: unknown };
export type RespostaEu = { status: number; corpo: unknown } | null;

export type Decisao =
  | { tipo: "estacao"; situacao: "ativo"; papel: PapelClinico }
  | { tipo: "primeira-senha"; situacao: "ativo" | "convite_pendente"; papel: PapelClinico }
  | { tipo: "recusar"; motivo: "perfil" | "inativa" }
  | { tipo: "indisponivel" };

export function urlDaApi(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";
}

export function urlDaAutenticacao(): string {
  return process.env.NEXT_PUBLIC_AUTENTICACAO_URL ?? "http://localhost:4020";
}

export function lerToken(): string | null {
  try {
    return sessionStorage.getItem(CHAVE_TOKEN);
  } catch {
    return null;
  }
}

export function lerUsuario(): UsuarioAtendimento | null {
  try {
    const valor: unknown = JSON.parse(sessionStorage.getItem(CHAVE_USUARIO) ?? "null");
    return ehUsuario(valor) ? valor : null;
  } catch {
    return null;
  }
}

export function guardarSessao(token: string, usuario: UsuarioAtendimento): void {
  sessionStorage.setItem(CHAVE_TOKEN, token);
  sessionStorage.setItem(CHAVE_USUARIO, JSON.stringify(usuario));
}

export function esquecerSessao(tokenEsperado?: string): void {
  if (tokenEsperado !== undefined && lerToken() !== tokenEsperado) return;
  try {
    sessionStorage.removeItem(CHAVE_TOKEN);
    sessionStorage.removeItem(CHAVE_USUARIO);
  } catch {
    // Sem acesso ao storage não há sessão guardada para apagar.
  }
}

export function ehPapelClinico(valor: unknown): valor is PapelClinico {
  return (PAPEIS_CLINICOS as readonly unknown[]).includes(valor);
}

export function estadoGuardado(
  token: string | null,
  usuario: UsuarioAtendimento | null,
): "nenhuma" | "orfa" | "ok" {
  if (!token) return "nenhuma";
  return ehPapelClinico(usuario?.papel) ? "ok" : "orfa";
}

/** Decide só com o validar; `null` quer dizer que falta olhar `GET /eu`. */
export function decidirPorValidar(papelConta: unknown, validar: RespostaValidar): Decisao | null {
  if (!ehPapelClinico(papelConta)) return { tipo: "recusar", motivo: "perfil" };

  const corpo = comoObjeto(validar.corpo);
  if (validar.status === 401) return { tipo: "recusar", motivo: "perfil" };
  if (validar.status === 403) {
    return { tipo: "recusar", motivo: corpo.erro === "conta_inativa" ? "inativa" : "perfil" };
  }
  if (validar.status !== 200) return { tipo: "indisponivel" };

  if (corpo.perfil !== "profissional") return { tipo: "recusar", motivo: "perfil" };
  const situacao = corpo.situacao;
  if (situacao !== "ativo" && situacao !== "convite_pendente") {
    return { tipo: "recusar", motivo: "inativa" };
  }
  if (Array.isArray(corpo.acoesRequeridas) && corpo.acoesRequeridas.includes("UPDATE_PASSWORD")) {
    return { tipo: "primeira-senha", situacao, papel: papelConta };
  }
  return null;
}

export function decidirAcesso(
  papelConta: unknown,
  validar: RespostaValidar,
  eu: RespostaEu,
): Decisao {
  const decisao = decidirPorValidar(papelConta, validar);
  if (decisao) return decisao;

  // Um 401 aqui não recusa: o validar acabou de aceitar o mesmo token.
  if (eu?.status === 403) return { tipo: "recusar", motivo: "perfil" };
  if (eu?.status !== 200) return { tipo: "indisponivel" };

  const corpo = comoObjeto(eu.corpo);
  if (corpo.situacao !== "ativo" || !ehPapelClinico(corpo.papel)) {
    return { tipo: "recusar", motivo: "perfil" };
  }
  return { tipo: "estacao", situacao: "ativo", papel: corpo.papel };
}

export function enderecoDaRecusa(motivo: "perfil" | "inativa", confirmado: boolean): string {
  const motivoDaUrl = motivo === "inativa" ? "inativa" : "sessao";
  return `/entrar?motivo=${motivoDaUrl}${confirmado ? "" : "&saida=pendente"}`;
}

export function deveReconsultar(momento: {
  visivel: boolean;
  pronto: boolean;
  emCurso: boolean;
  desdeUltimaMs: number;
  intervaloMs: number;
}): boolean {
  if (!momento.visivel || !momento.pronto || momento.emCurso) return false;
  return momento.desdeUltimaMs > momento.intervaloMs;
}

function comoObjeto(valor: unknown): Record<string, unknown> {
  return valor && typeof valor === "object" ? (valor as Record<string, unknown>) : {};
}

function ehUsuario(valor: unknown): valor is UsuarioAtendimento {
  const usuario = comoObjeto(valor);
  return (
    typeof usuario.nome === "string" &&
    typeof usuario.email === "string" &&
    ehPapelClinico(usuario.papel) &&
    (usuario.situacao === "ativo" || usuario.situacao === "convite_pendente") &&
    typeof usuario.primeiraSenha === "boolean"
  );
}
