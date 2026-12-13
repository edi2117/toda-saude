import Link from "next/link";

type Props = {
  titulo: string;
  textoEspera: string;
  hrefNovo?: string;
  rotuloNovo?: string;
};

export function TelaEspera({ titulo, textoEspera, hrefNovo, rotuloNovo }: Props) {
  return (
    <>
      <div className="person">
        <h2>{titulo}</h2>
        {hrefNovo && rotuloNovo ? (
          <Link href={hrefNovo} className="btn primary">
            {rotuloNovo}
          </Link>
        ) : null}
      </div>
      <div className="panel">
        <p className="hint" style={{ marginTop: 0 }}>
          {textoEspera}
        </p>
      </div>
    </>
  );
}