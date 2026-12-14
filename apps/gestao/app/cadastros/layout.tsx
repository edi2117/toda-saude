import { ShellAdministracao } from "./pacientes/shell-administracao";
import { tituloDocumento } from "../textos";

export const metadata = {
  title: tituloDocumento,
};

export default function CadastrosLayout({ children }: { children: React.ReactNode }) {
  return <ShellAdministracao>{children}</ShellAdministracao>;
}
