const CHAVE = "todasaude.gestao.token";
const CHAVE_USUARIO = "todasaude.gestao.usuario";

export function urlDaApiPublica() {
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";
}

export type Sessao =
  | { estado: "token"; token: string }
  | { estado: "redirecionando" }
  | { estado: "falha" };

export type PerfilSessao = "admin" | "gestor" | "profissional" | "paciente" | "";

const PERFIS_VALIDOS = new Set<string>(["admin", "gestor", "profissional", "paciente", ""]);

export type UsuarioSessao = {
  nome: string;
  email: string;
  papel: string;
  tipo: string;
  situacao: string;
  perfil?: PerfilSessao;
  clienteId?: string | null;
  clienteNome?: string | null;
};

export function lerToken(): string | null {
  return sessionStorage.getItem(CHAVE);
}

export function guardarToken(token: string) {
  sessionStorage.setItem(CHAVE, token);
}

export function guardarUsuario(usuario: UsuarioSessao) {
  sessionStorage.setItem(CHAVE_USUARIO, JSON.stringify(usuario));
}

export function lerUsuario(): UsuarioSessao | null {
  const cru = sessionStorage.getItem(CHAVE_USUARIO);
  if (!cru) return null;
  try {
    const json = JSON.parse(cru) as Partial<UsuarioSessao>;
    if (typeof json.nome !== "string" || typeof json.email !== "string") return null;
    const perfil =
      typeof json.perfil === "string" && PERFIS_VALIDOS.has(json.perfil)
        ? (json.perfil as PerfilSessao)
        : "";
    return {
      nome: json.nome,
      email: json.email,
      papel: typeof json.papel === "string" ? json.papel : "",
      tipo: typeof json.tipo === "string" ? json.tipo : "",
      situacao: typeof json.situacao === "string" ? json.situacao : "",
      perfil,
      clienteId: typeof json.clienteId === "string" ? json.clienteId : null,
      clienteNome: typeof json.clienteNome === "string" ? json.clienteNome : null,
    };
  } catch {
    return null;
  }
}

export function esquecerToken() {
  sessionStorage.removeItem(CHAVE);
  sessionStorage.removeItem(CHAVE_USUARIO);
}

export function entrar(): Promise<Sessao> {
  const guardado = lerToken();
  if (guardado) return Promise.resolve({ estado: "token", token: guardado });
  if (window.location.pathname !== "/entrar") {
    window.location.assign("/entrar");
  }
  return Promise.resolve({ estado: "redirecionando" });
}
