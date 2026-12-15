import { TelaEspera } from "../pacientes/tela-espera";

export default function PaginaUnidades() {
  return (
    <TelaEspera
      titulo="Unidades"
      textoEspera="A lista de unidades entra aqui."
      hrefNovo="/cadastros/unidades/novo"
      rotuloNovo="Nova unidade"
    />
  );
}
