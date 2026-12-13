import { TelaEspera } from "../pacientes/tela-espera";

export default function PaginaProtocolos() {
  return (
    <TelaEspera
      titulo="Protocolos"
      textoEspera="A lista de protocolos entra aqui."
      hrefNovo="/cadastros/protocolos/novo"
      rotuloNovo="Novo protocolo"
    />
  );
}
