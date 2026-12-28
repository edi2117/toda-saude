import { useEffect } from "react";

/** "Voltar" pode restaurar a página congelada, ainda em "Saindo…"; recarregar passa pela guarda de novo. */
export function useRecarregarAoVoltar(): void {
  useEffect(() => {
    function aoRestaurar(evento: PageTransitionEvent) {
      if (evento.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", aoRestaurar);
    return () => window.removeEventListener("pageshow", aoRestaurar);
  }, []);
}
