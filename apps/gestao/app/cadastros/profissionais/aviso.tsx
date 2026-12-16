"use client";

import { useEffect, useRef } from "react";

export const AVISO_SALVO = "Dados salvos com sucesso.";
export const ESPERA_SALVO_MS = 3000;

export function pausarSalvo() {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ESPERA_SALVO_MS);
  });
}

export function AvisoSalvo() {
  const aviso = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    aviso.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <p ref={aviso} role="status" style={{ margin: "0 0 14px", fontSize: 14, fontWeight: 700, color: "#047857" }}>
      {AVISO_SALVO}
    </p>
  );
}
