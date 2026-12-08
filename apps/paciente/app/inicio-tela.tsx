import type { Inicio } from "../lib/inicio";
import { HistoricoFamiliar } from "./historico";
import { QualidadeDeVida } from "./qualidade";
import { Sair } from "./sair";

interface InicioTelaProps {
  inicio: Inicio;
}

export function InicioTela({ inicio }: InicioTelaProps) {
  const fase = [inicio.idade, inicio.fase].filter((parte) => parte).join(" · ");

  return (
    <main className="coluna">
      <header className="barra">
        <div>
          <p className="quem">{inicio.rotuloProfissional}</p>
          <h1>{inicio.profissional ?? "Ainda não há profissional"}</h1>
        </div>
        <div className="linha">
          <a className="btn-ghost" href="/login">Entrar</a>
          <Sair />
        </div>
      </header>

      <article className="cartao">
        <div className="linha-id">
          <button type="button" className="foto" aria-label="Abrir cadastro">
            Foto
          </button>
          <div>
            {inicio.selo ? <span className="selo">{inicio.selo}</span> : null}
            <h2>{inicio.nome ?? "Ainda não há ficha"}</h2>
            {fase ? <p>{fase}</p> : null}
            {inicio.programa ? <p>{inicio.programa}</p> : null}
          </div>
        </div>
        <div className="meta">
          <small>Tipo sanguíneo</small>
          <b>{inicio.tipoSanguineo ?? "Ainda não há registro."}</b>
        </div>
      </article>

      <p className="explica">{inicio.explicacao ?? "Ainda não há linha de cuidado."}</p>

      <h2 className="secao">Última aferição</h2>
      {inicio.afericoes.length === 0 ? <p className="item">Ainda não há aferição.</p> : (
        <div className="grade">
          {inicio.afericoes.map((item) => (
            <article className="vital" key={item.rotulo}>
              <small>{item.rotulo}</small>
              <b>{item.valor ?? "Ainda não há registro."}</b>
            </article>
          ))}
        </div>
      )}

      <h2 className="secao">Atividades</h2>
      {inicio.atividades.length === 0 ? <p className="item">Ainda não há atividade.</p> : (
        inicio.atividades.map((item) => (
          <article className="item" key={`${item.nome}-${item.data}`}>
            <h3>{item.nome}</h3>
            <p>{item.duracao} · {item.data}</p>
          </article>
        ))
      )}

      <div className="secao">
        <QualidadeDeVida nota={inicio.qualidadeDeVida} />
      </div>

      <h2 className="secao">Dados de controle</h2>
      <div className="grade">
        {inicio.controle.map((item) => (
          <article className={item.rotulo === "Doenças crônicas" ? "vital largo" : "vital"} key={item.rotulo}>
            <span className="trava">{item.trava}</span>
            <small>{item.rotulo}</small>
            <b>{item.valor ?? "Ainda não há registro."}</b>
          </article>
        ))}
      </div>

      <HistoricoFamiliar valorInicial={inicio.historicoFamiliar} />
    </main>
  );
}
