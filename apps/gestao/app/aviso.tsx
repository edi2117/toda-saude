"use client";

import { useEffect, useRef, useState } from "react";

let ouvintes: Array<(texto: string) => void> = [];

export function mostrarAviso(texto: string) {
  for (const ouvinte of ouvintes) ouvinte(texto);
}

export function assinarAviso(ouvinte: (texto: string) => void): () => void {
  ouvintes.push(ouvinte);
  return () => {
    ouvintes = ouvintes.filter((atual) => atual !== ouvinte);
  };
}

export function Aviso() {
  const [texto, setTexto] = useState<string | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const cancelar = () => {
      if (temporizador.current !== null) {
        clearTimeout(temporizador.current);
        temporizador.current = null;
      }
    };
    const desassinar = assinarAviso((novo) => {
      cancelar();
      setTexto(novo);
      temporizador.current = setTimeout(() => {
        temporizador.current = null;
        setTexto(null);
      }, 5000);
    });
    return () => {
      desassinar();
      cancelar();
    };
  }, []);

  if (!texto) return null;

  return (
    <div
      role="status"
      style={{
        position: "fixed",
        left: 16,
        bottom: 16,
        maxWidth: "420px",
        padding: "12px 16px",
        borderRadius: "8px",
        background: "var(--navy)",
        color: "#ffffff",
        boxShadow: "0 8px 24px rgba(15, 23, 42, 0.25)",
        zIndex: 50,
      }}
    >
      {texto}
    </div>
  );
}
