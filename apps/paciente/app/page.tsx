import { inicioVazio } from "../lib/inicio";
import { InicioTela } from "./inicio-tela";

export default function Page() {
  return <InicioTela inicio={inicioVazio()} />;
}
