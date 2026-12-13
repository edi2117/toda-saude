import { home } from "./textos";

const icones = [
  <svg key="mapa" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z" />
    <circle cx="12" cy="10" r="2.2" />
  </svg>,
  <svg key="indicadores" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M4 19V5M4 19h16" />
    <path d="M8 15v-4M12 15V8M16 15v-6" />
  </svg>,
  <svg key="campanha" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M5 6h14M5 12h14M5 18h9" />
    <circle cx="18" cy="18" r="3" />
  </svg>,
];

export default function Page() {
  return (
    <section className="wrap">
      <p className="kicker">{home.kicker}</p>
      <h1>{home.h1}</h1>
      <p className="lead">{home.lead}</p>
      <div className="actions">
        <a className="btn primary" href="/cadastrar">
          {home.pedirAcesso}
        </a>
        <a className="btn ghost" href="/quem-somos">
          {home.lerProjeto}
        </a>
      </div>
      <div className="places">
        {home.places.map((place) => (
          <article className="place" key={place.titulo}>
            <h2>{place.titulo}</h2>
            <p>{place.texto}</p>
          </article>
        ))}
      </div>
      <div className="grid">
        {home.cards.map((card, indice) => (
          <article className="card" key={card.titulo}>
            <div className="ico" aria-hidden="true">
              {icones[indice]}
            </div>
            <h2>{card.titulo}</h2>
            <p>{card.texto}</p>
          </article>
        ))}
      </div>
      <div className="band">
        {home.band.map((item) => (
          <div key={item.titulo}>
            <h2>{item.titulo}</h2>
            <p>{item.texto}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
