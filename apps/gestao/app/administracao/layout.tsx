import { ShellAdministracao } from "../cadastros/pacientes/shell-administracao";
import { tituloDocumento } from "../textos";

export const metadata = {
  title: tituloDocumento,
};

export default function AdministracaoLayout({ children }: { children: React.ReactNode }) {
  return <ShellAdministracao>{children}</ShellAdministracao>;
}
