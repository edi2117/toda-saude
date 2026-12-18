"use client";

import { useEffect, useRef, useState } from "react";
import { baixarImagemCampanha, type Campanha } from "@todasaude/api-client";

// Mantém endereços temporários (object URLs) só das campanhas visíveis: os que saem da página
// são revogados, e todos são revogados ao desmontar.
// urls[id]: string = pronta · null = falhou · ausente = carregando.
export function useImagensCampanha(base: string, token: string, visiveis: Campanha[]) {
  const [urls, setUrls] = useState<Record<string, string | null>>({});
  const vivas = useRef(new Map<string, string>());
  const chave = visiveis
    .filter((c) => c.temImagem)
    .map((c) => c.id)
    .join(",");

  useEffect(() => {
    const ids = new Set(chave ? chave.split(",") : []);
    let ativo = true;
    for (const [id, url] of vivas.current) {
      if (!ids.has(id)) {
        URL.revokeObjectURL(url);
        vivas.current.delete(id);
      }
    }
    setUrls((atual) => Object.fromEntries(Object.entries(atual).filter(([id]) => ids.has(id))));
    for (const id of ids) {
      if (vivas.current.has(id)) continue;
      void baixarImagemCampanha(base, token, id).then((resposta) => {
        if (!ativo) return;
        if (!resposta.ok) {
          setUrls((atual) => ({ ...atual, [id]: null }));
          return;
        }
        const url = URL.createObjectURL(resposta.corpo);
        vivas.current.set(id, url);
        setUrls((atual) => ({ ...atual, [id]: url }));
      });
    }
    return () => {
      ativo = false;
    };
  }, [base, token, chave]);

  useEffect(
    () => () => {
      for (const url of vivas.current.values()) URL.revokeObjectURL(url);
      vivas.current.clear();
    },
    [],
  );

  return urls;
}
