import { quemSomos } from "../textos";

export const metadata = {
  title: "Gestão de Saúde — quem-somos",
};

export default function Page() {
  return (
    <section className="wrap prose">
      <p className="kicker">{quemSomos.kicker}</p>
      <h1>{quemSomos.h1}</h1>
      {quemSomos.paragrafos.map((texto) => (
        <p key={texto}>{texto}</p>
      ))}
      <h2>{quemSomos.ondeCabe}</h2>
      <div className="places">
        {quemSomos.places.map((place) => (
          <article className="place" key={place.titulo}>
            <h2>{place.titulo}</h2>
            <p>{place.texto}</p>
          </article>
        ))}
      </div>
      <h2>{quemSomos.tresPortas}</h2>
      <div className="grid">
        {quemSomos.portas.map((porta) => (
          <article className="card" key={porta.titulo}>
            <h2>{porta.titulo}</h2>
            <p>{porta.texto}</p>
          </article>
        ))}
      </div>
      <h2>{quemSomos.contrato}</h2>
      {quemSomos.contratoTexto.map((texto) => (
        <p key={texto}>{texto}</p>
      ))}
      <div className="actions">
        <a className="btn primary" href="/cadastrar">
          {quemSomos.pedirAcesso}
        </a>
        <a className="btn ghost" href="/">
          {quemSomos.voltar}
        </a>
      </div>
    </section>
  );
}
