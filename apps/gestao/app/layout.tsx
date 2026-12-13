import { Inter } from "next/font/google";
import "./globals.css";
import { ShellAdministracao } from "./cadastros/pacientes/shell-administracao";
import { tituloDocumento } from "./textos";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata = {
  title: tituloDocumento,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body>
        <ShellAdministracao>{children}</ShellAdministracao>
      </body>
    </html>
  );
}
