import { TelaEspera } from "../pacientes/tela-espera";

export default function PaginaCampanhas() {
  return (
    <TelaEspera
      titulo="Campanhas"
      textoEspera="A lista de campanhas entra aqui."
      hrefNovo="/cadastros/campanhas/novo"
      rotuloNovo="Nova campanha"
    />
  );
}
