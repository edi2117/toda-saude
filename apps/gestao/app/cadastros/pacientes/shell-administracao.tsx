"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { garantirUsuarioDaSessao } from "../profissionais/credencial";
import type { UsuarioSessao } from "../profissionais/sessao";

type GrupoId = "agend" | "cli" | "prof" | "pac" | "camp" | "prot" | "unid";

const GRUPOS: {
  id: Exclude<GrupoId, "agend">;
  label: string;
  prefix: string;
  lista: string;
  novo: string;
}[] = [
  {
    id: "cli",
    label: "Clientes",
    prefix: "/cadastros/clientes",
    lista: "/cadastros/clientes",
    novo: "/cadastros/clientes/novo",
  },
  {
    id: "prof",
    label: "Profissional",
    prefix: "/cadastros/profissionais",
    lista: "/cadastros/profissionais",
    novo: "/cadastros/profissionais/novo",
  },
  {
    id: "pac",
    label: "Pacientes",
    prefix: "/cadastros/pacientes",
    lista: "/cadastros/pacientes",
    novo: "/cadastros/pacientes/novo",
  },
  {
    id: "camp",
    label: "Campanhas",
    prefix: "/cadastros/campanhas",
    lista: "/cadastros/campanhas",
    novo: "/cadastros/campanhas/novo",
  },
  {
    id: "prot",
    label: "Protocolos",
    prefix: "/cadastros/protocolos",
    lista: "/cadastros/protocolos",
    novo: "/cadastros/protocolos/novo",
  },
  {
    id: "unid",
    label: "Unidades",
    prefix: "/cadastros/unidades",
    lista: "/cadastros/unidades",
    novo: "/cadastros/unidades/novo",
  },
];

function grupoDoPath(pathname: string): GrupoId | null {
  if (
    pathname === "/cadastros/agendamentos" ||
    pathname.startsWith("/cadastros/agendamentos/")
  ) {
    return "agend";
  }
  for (const g of GRUPOS) {
    if (pathname === g.prefix || pathname.startsWith(`${g.prefix}/`)) return g.id;
  }
  return null;
}

function itemAtivo(pathname: string, href: string, prefix: string): boolean {
  if (href.endsWith("/novo")) return pathname === href;
  if (href === prefix) {
    return pathname === prefix || (pathname.startsWith(`${prefix}/`) && !pathname.endsWith("/novo"));
  }
  return pathname === href;
}

export function ShellAdministracao({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const grupoAtual = useMemo(() => grupoDoPath(pathname), [pathname]);
  const [aberto, setAberto] = useState<GrupoId | null>(grupoAtual);
  const [usuario, setUsuario] = useState<UsuarioSessao | null>(null);

  useEffect(() => {
    if (grupoAtual) setAberto(grupoAtual);
  }, [grupoAtual]);

  useEffect(() => {
    let ativo = true;
    void garantirUsuarioDaSessao().then((lido) => {
      if (ativo) setUsuario(lido);
    });
    return () => {
      ativo = false;
    };
  }, []);

  const alternar = useCallback((id: GrupoId) => {
    setAberto((atual) => (atual === id ? null : id));
  }, []);

  const homeOn = pathname === "/administracao";
  const ehAdmin = usuario?.perfil === "admin";
  const hrefClienteGestor = usuario?.clienteId
    ? `/cadastros/clientes/${usuario.clienteId}`
    : "/cadastros/clientes";

  return (
    <div className="app-shell">
      <aside className="lado">
        <div className="brand">
          <strong>Toda Saúde Municipal IA</strong>
          <span>Administração</span>
        </div>
        <nav className="menu" aria-label="Administração">
          <Link href="/administracao" className={`menu-item${homeOn ? " on" : ""}`}>
            Home
          </Link>
          <div>
            <button
              type="button"
              className="menu-item grupo-btn"
              aria-expanded={aberto === "agend"}
              aria-controls="sub-agend"
              onClick={() => alternar("agend")}
            >
              Agendamentos
              <span className="seta" aria-hidden="true" />
            </button>
            <div className={`sanfona${aberto === "agend" ? " aberta" : ""}`} id="sub-agend">
              <div className="sub">
                <Link
                  href="/cadastros/agendamentos"
                  className={`menu-item${pathname === "/cadastros/agendamentos" ? " on" : ""}`}
                >
                  Criar Horário / Add Médico
                </Link>
                <Link
                  href="/cadastros/agendamentos/agendar"
                  className={`menu-item${pathname === "/cadastros/agendamentos/agendar" ? " on" : ""}`}
                >
                  Agendar Paciente
                </Link>
              </div>
            </div>
          </div>
          {GRUPOS.map((grupo) => {
            if (grupo.id === "cli" && !ehAdmin) {
              const clienteOn =
                pathname === grupo.prefix || pathname.startsWith(`${grupo.prefix}/`);
              return (
                <Link
                  key={grupo.id}
                  href={hrefClienteGestor}
                  className={`menu-item${clienteOn ? " on" : ""}`}
                >
                  {grupo.label}
                </Link>
              );
            }
            const expandido = aberto === grupo.id;
            const listaOn = itemAtivo(pathname, grupo.lista, grupo.prefix);
            const novoOn = itemAtivo(pathname, grupo.novo, grupo.prefix);
            return (
              <div key={grupo.id}>
                <button
                  type="button"
                  className="menu-item grupo-btn"
                  aria-expanded={expandido}
                  aria-controls={`sub-${grupo.id}`}
                  onClick={() => alternar(grupo.id)}
                >
                  {grupo.label}
                  <span className="seta" aria-hidden="true" />
                </button>
                <div className={`sanfona${expandido ? " aberta" : ""}`} id={`sub-${grupo.id}`}>
                  <div className="sub">
                    <Link
                      href={grupo.lista}
                      className={`menu-item${listaOn ? " on" : ""}`}
                    >
                      Lista
                    </Link>
                    <Link href={grupo.novo} className={`menu-item${novoOn ? " on" : ""}`}>
                      Novo
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </nav>
      </aside>
      <div className="miolo">
        <div className="desk">{children}</div>
      </div>
    </div>
  );
}