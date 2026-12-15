"use client";

import { usePathname } from "next/navigation";
import { marca, nav, rodape } from "./textos";

export function Casca({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <>
      <header className="top">
        <a className="brand" href="/">
          <strong>{marca.nome}</strong>
          <span>{marca.subtitulo}</span>
        </a>
        <nav className="nav" aria-label="Site público">
          {nav.map((item) => {
            const classe = [
              item.href === "/cadastrar" ? "cta" : "",
              pathname === item.href ? "on" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <a key={item.href} href={item.href} className={classe || undefined}>
                {item.rotulo}
              </a>
            );
          })}
        </nav>
      </header>
      <main>{children}</main>
      <footer>
        <span>{rodape.esquerda}</span>
        <span>{rodape.direita}</span>
      </footer>
    </>
  );
}
