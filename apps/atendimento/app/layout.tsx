import "./globals.css";

export const metadata = {
  title: "Toda Saúde — Atendimento",
  description: "Estação da equipe na UBS.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
