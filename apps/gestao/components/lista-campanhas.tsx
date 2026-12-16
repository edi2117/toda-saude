"use client";

import { useMemo, useRef, useState } from "react";
import type { Campanha } from "@todasaude/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  dataBr,
  filtrarCampanhas,
  hojeIso,
  ordenarCampanhas,
  ROTULO_SITUACAO,
  situacaoDaCampanha,
  type SituacaoCampanha,
} from "@/lib/campanhas";

export type ColunaCampanha = "titulo" | "periodo" | "situacao" | "folder" | "web";

const ROTULO_COLUNA: Record<ColunaCampanha, string> = {
  titulo: "Campanha",
  periodo: "Período",
  situacao: "Situação",
  folder: "Folder",
  web: "Exibir na web",
};

const TODAS_AS_COLUNAS: ColunaCampanha[] = ["titulo", "periodo", "situacao", "folder", "web"];

const controle = {
  width: "100%",
  minHeight: 44,
  background: "#fff",
  border: "1px solid #cbd5e1",
  borderRadius: 10,
  padding: "10px 12px",
  boxSizing: "border-box" as const,
};

function varianteSituacao(situacao: SituacaoCampanha) {
  if (situacao === "em_andamento") return "success" as const;
  if (situacao === "agendada") return "info" as const;
  return "default" as const;
}

export type ListaCampanhasProps = {
  campanhas: Campanha[];
  /** Colunas exibidas, na ordem dada. Padrão: todas. */
  colunas?: ColunaCampanha[];
  /** Mostra o campo de busca por título e subtítulo. Padrão: true. */
  busca?: boolean;
  /** Linhas por página. Padrão: 20. */
  tamanhoPagina?: number;
  /** Legenda da tabela, lida por leitor de tela. */
  legenda?: string;
  /** Texto quando não há nenhuma campanha. */
  vazio?: string;
  /** Dia de referência (AAAA-MM-DD) para calcular a situação. Padrão: hoje. */
  hoje?: string;
};

export function ListaCampanhas({
  campanhas,
  colunas = TODAS_AS_COLUNAS,
  busca = true,
  tamanhoPagina = 20,
  legenda = "Lista de campanhas",
  vazio = "Nenhuma campanha cadastrada.",
  hoje,
}: ListaCampanhasProps) {
  const [pagina, setPagina] = useState(1);
  const [termo, setTermo] = useState("");
  const lista = useRef<HTMLDivElement>(null);
  const referencia = hoje ?? hojeIso();

  const visiveis = useMemo(
    () => filtrarCampanhas(ordenarCampanhas(campanhas, referencia), termo),
    [campanhas, referencia, termo],
  );

  const total = visiveis.length;
  const paginas = Math.max(1, Math.ceil(total / tamanhoPagina));
  const atual = Math.min(pagina, paginas);
  const inicio = (atual - 1) * tamanhoPagina;
  const fatia = visiveis.slice(inicio, inicio + tamanhoPagina);

  function irPara(proxima: number) {
    setPagina(Math.min(Math.max(proxima, 1), paginas));
    if (lista.current) lista.current.scrollTop = 0;
  }

  function celula(coluna: ColunaCampanha, campanha: Campanha) {
    switch (coluna) {
      case "titulo":
        return (
          <>
            <span className="font-semibold text-foreground">{campanha.titulo}</span>
            {campanha.subtitulo ? (
              <span className="block text-sm text-muted-foreground">{campanha.subtitulo}</span>
            ) : null}
          </>
        );
      case "periodo":
        return `${dataBr(campanha.inicio)} a ${dataBr(campanha.fim)}`;
      case "situacao": {
        const situacao = situacaoDaCampanha(campanha, referencia);
        return <Badge variant={varianteSituacao(situacao)}>{ROTULO_SITUACAO[situacao]}</Badge>;
      }
      case "folder":
        return campanha.temImagem ? "Sim" : "Não";
      case "web":
        return campanha.exibirNaWeb ? "Sim" : "Não";
    }
  }

  return (
    <Card className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {busca ? (
        <div className="flex shrink-0 flex-wrap items-end gap-3 px-4 pt-4 pb-1.25">
          <div className="flex w-64 max-w-full flex-col gap-1">
            <label htmlFor="busca-campanhas" className="text-sm font-medium text-foreground">
              Busca
            </label>
            <input
              id="busca-campanhas"
              type="search"
              autoComplete="off"
              maxLength={200}
              placeholder="Título ou subtítulo"
              style={controle}
              value={termo}
              onChange={(evento) => {
                setTermo(evento.target.value);
                setPagina(1);
              }}
            />
          </div>
        </div>
      ) : null}
      {termo.trim() ? (
        <p className="shrink-0 px-4 pt-2 text-sm text-muted-foreground">Resultados para “{termo.trim()}”.</p>
      ) : null}
      <div ref={lista} className="min-h-0 min-w-0 flex-1 overflow-auto">
        <Table className="w-max min-w-full">
          <TableCaption>{legenda}</TableCaption>
          <TableHeader>
            <TableRow>
              {colunas.map((coluna) => (
                <TableHead key={coluna} scope="col">
                  {ROTULO_COLUNA[coluna]}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {fatia.length === 0 ? (
              <TableRow>
                <TableCell colSpan={colunas.length} className="py-8 text-muted-foreground">
                  {termo.trim() ? "Nenhuma campanha encontrada." : vazio}
                </TableCell>
              </TableRow>
            ) : (
              fatia.map((campanha) => (
                <TableRow key={campanha.id}>
                  {colunas.map((coluna) => (
                    <TableCell key={coluna}>{celula(coluna, campanha)}</TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      {total > 0 ? (
        <CardFooter className="shrink-0 justify-between gap-3 border-t border-border px-4 py-3">
          <p className="text-sm text-muted-foreground">
            {inicio + 1}–{inicio + fatia.length} de {total}
          </p>
          {paginas > 1 ? (
            <nav aria-label="Paginação" className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={atual === 1} onClick={() => irPara(atual - 1)}>
                Anterior
              </Button>
              {Array.from({ length: paginas }, (_, indice) => indice + 1).map((numero) => (
                <Button
                  key={numero}
                  type="button"
                  variant={numero === atual ? "default" : "outline"}
                  size="sm"
                  aria-current={numero === atual ? "page" : undefined}
                  onClick={() => irPara(numero)}
                >
                  {numero}
                </Button>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={atual === paginas}
                onClick={() => irPara(atual + 1)}
              >
                Próxima
              </Button>
            </nav>
          ) : null}
        </CardFooter>
      ) : null}
    </Card>
  );
}
