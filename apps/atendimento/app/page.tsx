import Link from "next/link";
import { Status } from "./status";

export default function Page() {
  return (
    <main className="estreito">
      <h1>Atendimento</h1>
      <p>Estação da equipe na UBS. Papéis medicina, enfermagem, odontologia e apoio.</p>
      <p>
        <Link href="/agenda">Agenda</Link>
      </p>
      <Status />
    </main>
  );
}
