import { Casca } from "./casca";

export const metadata = {
  title: "Gestão de Saúde",
};

export default function PublicoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="publico">
      <Casca>{children}</Casca>
    </div>
  );
}
