import { entrar } from "../textos";

export const metadata = {
  title: "Gestão de Saúde — login",
};

export default function Page() {
  return (
    <section>
      <div className="panel">
        <p className="kicker">{entrar.kicker}</p>
        <h1>{entrar.h1}</h1>
        <p className="lead">{entrar.aviso}</p>
        <p className="hint">
          {entrar.hint} <a href={entrar.href}>{entrar.link}</a>.
        </p>
      </div>
    </section>
  );
}
