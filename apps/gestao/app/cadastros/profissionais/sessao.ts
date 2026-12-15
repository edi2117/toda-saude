const CHAVE = "todasaude.gestao.token";
const VERIFICADOR = "todasaude.gestao.verificador";
const ENTRADAS = [/^\/cadastros\/profissionais(\/|$)/, /^\/cadastros\/campanhas(\/|$)/];
const SEM_SESSAO = "http://localhost:3013/cadastros/profissionais";
const CLIENTE = "todasaude-web";
const CHAVE_USUARIO = "todasaude.gestao.usuario";

function rotaDeEntrada(caminho: string) {
  return ENTRADAS.some((rota) => rota.test(caminho));
}

function redirectAtual() {
  return rotaDeEntrada(window.location.pathname)
    ? window.location.origin + window.location.pathname
    : SEM_SESSAO;
}

export type Sessao =
  | { estado: "token"; token: string }
  | { estado: "redirecionando" }
  | { estado: "falha" };

export type UsuarioSessao = {
  nome: string;
  email: string;
  papel: string;
  tipo: string;
  situacao: string;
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
    return {
      nome: json.nome,
      email: json.email,
      papel: typeof json.papel === "string" ? json.papel : "",
      tipo: typeof json.tipo === "string" ? json.tipo : "",
      situacao: typeof json.situacao === "string" ? json.situacao : "",
    };
  } catch {
    return null;
  }
}

export function esquecerToken() {
  sessionStorage.removeItem(CHAVE);
  sessionStorage.removeItem(CHAVE_USUARIO);
}

let emCurso: Promise<Sessao> | null = null;

export function entrar(keycloakUrl?: string): Promise<Sessao> {
  if (!keycloakUrl) {
    const guardado = lerToken();
    if (guardado) return Promise.resolve({ estado: "token", token: guardado });
    if (window.location.pathname !== "/entrar") {
      window.location.assign("/entrar");
    }
    return Promise.resolve({ estado: "redirecionando" });
  }
  emCurso ??= executar(keycloakUrl).finally(() => {
    emCurso = null;
  });
  return emCurso;
}

async function executar(keycloakUrl: string): Promise<Sessao> {
  const atual = new URL(window.location.href);
  const codigo = atual.searchParams.get("code");
  if (codigo && rotaDeEntrada(atual.pathname)) {
    const verificador = sessionStorage.getItem(VERIFICADOR);
    sessionStorage.removeItem(VERIFICADOR);
    atual.searchParams.delete("code");
    atual.searchParams.delete("session_state");
    atual.searchParams.delete("iss");
    window.history.replaceState({}, "", `${atual.pathname}${atual.search}`);
    if (!verificador) return { estado: "falha" };
    const token = await trocarCodigo(keycloakUrl, codigo, verificador);
    if (!token) return { estado: "falha" };
    guardarToken(token);
    return { estado: "token", token };
  }
  const guardado = lerToken();
  if (guardado) return { estado: "token", token: guardado };

  const verificador = verificadorNovo();
  sessionStorage.setItem(VERIFICADOR, verificador);
  const desafio = await codeChallenge(verificador);
  const destino = new URL(
    `${keycloakUrl.replace(/\/$/, "")}/realms/todasaude/protocol/openid-connect/auth`,
  );
  destino.searchParams.set("client_id", CLIENTE);
  destino.searchParams.set("redirect_uri", redirectAtual());
  destino.searchParams.set("response_type", "code");
  destino.searchParams.set("scope", "openid");
  destino.searchParams.set("code_challenge", desafio);
  destino.searchParams.set("code_challenge_method", "S256");
  window.location.assign(destino.toString());
  return { estado: "redirecionando" };
}

async function trocarCodigo(keycloakUrl: string, codigo: string, verificador: string) {
  const corpo = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: CLIENTE,
    code: codigo,
    redirect_uri: redirectAtual(),
    code_verifier: verificador,
  });
  const resposta = await fetch(
    `${keycloakUrl.replace(/\/$/, "")}/realms/todasaude/protocol/openid-connect/token`,
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: corpo,
    },
  );
  if (!resposta.ok) return null;
  const json = (await resposta.json()) as { access_token?: unknown };
  return typeof json.access_token === "string" ? json.access_token : null;
}

function verificadorNovo() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

async function codeChallenge(verificador: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verificador));
  return base64url(new Uint8Array(hash));
}

function base64url(bytes: Uint8Array) {
  let texto = "";
  for (const byte of bytes) texto += String.fromCharCode(byte);
  return btoa(texto).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
