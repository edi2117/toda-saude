"use client";

import { useEffect, useState } from "react";

const CHAVE = "todasaude.atendimento.token";
const VERIFICADOR = "todasaude.atendimento.verificador";
const REDIRECT = "http://localhost:3012/entrar";
const CLIENTE = "todasaude-web";

type Sessao =
  | { estado: "token"; token: string }
  | { estado: "redirecionando" }
  | { estado: "falha" };

let emCurso: Promise<Sessao> | null = null;

export default function Entrar() {
  const [texto, setTexto] = useState("Consultando a API…");

  useEffect(() => {
    let ativo = true;
    void entrar(urlDoKeycloak()).then(async (sessao) => {
      if (!ativo || sessao.estado === "redirecionando") return;
      if (sessao.estado === "falha") {
        setTexto("Sessão inválida.");
        return;
      }
      const frase = await fraseDeEu(sessao.token);
      if (ativo) setTexto(frase);
    });
    return () => {
      ativo = false;
    };
  }, []);

  return <p>{texto}</p>;
}

function urlDoKeycloak() {
  return process.env.NEXT_PUBLIC_KEYCLOAK_URL ?? "http://localhost:8080";
}

function urlDaApi() {
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";
}

function entrar(keycloakUrl: string): Promise<Sessao> {
  emCurso ??= executar(keycloakUrl).finally(() => {
    emCurso = null;
  });
  return emCurso;
}

async function executar(keycloakUrl: string): Promise<Sessao> {
  const atual = new URL(window.location.href);
  const codigo = atual.searchParams.get("code");
  if (codigo && atual.pathname === "/entrar") {
    const verificador = sessionStorage.getItem(VERIFICADOR);
    sessionStorage.removeItem(VERIFICADOR);
    atual.searchParams.delete("code");
    atual.searchParams.delete("session_state");
    atual.searchParams.delete("iss");
    window.history.replaceState({}, "", `${atual.pathname}${atual.search}`);
    if (!verificador) return { estado: "falha" };
    const token = await trocarCodigo(keycloakUrl, codigo, verificador);
    if (!token) return { estado: "falha" };
    sessionStorage.setItem(CHAVE, token);
    return { estado: "token", token };
  }

  const guardado = sessionStorage.getItem(CHAVE);
  if (guardado) return { estado: "token", token: guardado };

  const verificador = verificadorNovo();
  sessionStorage.setItem(VERIFICADOR, verificador);
  const desafio = await codeChallenge(verificador);
  const destino = new URL(
    `${keycloakUrl.replace(/\/$/, "")}/realms/todasaude/protocol/openid-connect/auth`,
  );
  destino.searchParams.set("client_id", CLIENTE);
  destino.searchParams.set("redirect_uri", REDIRECT);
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
    redirect_uri: REDIRECT,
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

async function fraseDeEu(token: string) {
  let resposta: Response;
  try {
    resposta = await fetch(`${urlDaApi()}/eu`, {
      headers: { authorization: `Bearer ${token}` },
    });
  } catch {
    return "A API ainda não respondeu.";
  }
  const texto = await resposta.text();
  let json: unknown = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    return "A API ainda não respondeu.";
  }
  if (!resposta.ok) {
    if (
      json &&
      typeof json === "object" &&
      "mensagem" in json &&
      typeof json.mensagem === "string"
    ) {
      return json.mensagem;
    }
    return "A API ainda não respondeu.";
  }
  const situacao =
    json && typeof json === "object" && "situacao" in json && typeof json.situacao === "string"
      ? json.situacao
      : "";
  if (situacao === "ativo") return "Senha definida.";
  if (situacao === "convite_pendente") return "A troca de senha não foi concluída.";
  return "Sessão inválida.";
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
