import { TelaEspera } from "./tela-espera";

export default function PaginaPacientes() {
  return (
    <TelaEspera
      titulo="Pacientes"
      textoEspera="A lista de pacientes entra aqui."
      hrefNovo="/cadastros/pacientes/novo"
      rotuloNovo="Novo paciente"
    />
  );
}
