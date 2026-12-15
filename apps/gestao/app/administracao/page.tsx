import { Status } from "../status";
import { fraseHome, tituloHome } from "../textos";

export default function Page() {
  return (
    <>
      <div className="person">
        <h1>{tituloHome}</h1>
      </div>
      <div className="panel">
        <p className="hint" style={{ marginTop: 0 }}>
          {fraseHome}
        </p>
        <Status />
      </div>
    </>
  );
}
