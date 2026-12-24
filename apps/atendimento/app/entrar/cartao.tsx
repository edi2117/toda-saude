import type { ReactNode } from "react";

export function Cartao({
  kicker,
  titulo,
  children,
}: {
  kicker: string;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <main className="login-screen">
      <section className="login-card" aria-labelledby="titulo-acesso">
        <div className="login-brand">
          <div className="brand-mark" aria-hidden="true">
            TS
          </div>
          <div>
            <strong>Toda Saúde</strong>
            <span>Estação de atendimento</span>
          </div>
        </div>
        <p className="login-eyebrow">{kicker}</p>
        <h1 id="titulo-acesso">{titulo}</h1>
        {children}
      </section>
    </main>
  );
}
