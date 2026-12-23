"use client";

import { useMemo, useRef, useState } from "react";
import type { Campanha } from "@todasaude/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CampanhaWeb } from "@/components/campanha-web";
import { Card, CardFooter } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useImagensCampanha } from "@/components/use-imagens-campanha";
import {
  dataBr,
  filtrarCampanhas,
  filtrarPorPeriodo,
  hojeIso,
  intervaloValido,
  ordenarCampanhas,
  ROTULO_SITUACAO,
  situacaoDaCampanha,
  type SituacaoCampanha,
} from "@/lib/campanhas";

export type ColunaCampanha = "titulo" | "periodo" | "situacao" | "folder" | "web" | "cliente";

const ROTULO_COLUNA: Record<ColunaCampanha, string> = {
  titulo: "Campanha",
  periodo: "Período",
  situacao: "Situação",
  folder: "Folder",
  web: "Exibir na web",
  cliente: "Cliente",
};

const TODAS_AS_COLUNAS: ColunaCampanha[] = ["folder", "titulo", "periodo", "situacao", "web"];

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

type Filtro = { termo: string; de: string; ate: string };
const SEM_FILTRO: Filtro = { termo: "", de: "", ate: "" };

export type ListaCampanhasProps = {
  campanhas: Campanha[];
  /** Endereço base da API, para baixar as miniaturas. */
  base: string;
  /** Token da sessão, enviado ao baixar as miniaturas. */
  token: string;
  /** Abre a pré-visualização “como na web” ao clicar numa linha. Padrão: true. */
  previa?: boolean;
  /** Colunas exibidas, na ordem dada. Padrão: todas. */
  colunas?: ColunaCampanha[];
  /** Mostra o campo de busca por título e subtítulo. Padrão: true. */
  busca?: boolean;
  /** Linhas por página. Padrão: 15. */
  tamanhoPagina?: number;
  /** Legenda da tabela, lida por leitor de tela. */
  legenda?: string;
  /** Texto quando não há nenhuma campanha. */
  vazio?: string;
  /** Dia de referência (AAAA-MM-DD) para calcular a situação. Padrão: hoje. */
  hoje?: string;
  /** Inclui a coluna Cliente (uso do admin). Padrão: false. */
  mostrarCliente?: boolean;
};

export function ListaCampanhas({
  campanhas,
  base,
  token,
  previa = true,
  colunas = TODAS_AS_COLUNAS,
  busca = true,
  tamanhoPagina = 15,
  legenda = "Lista de campanhas",
  vazio = "Nenhuma campanha cadastrada.",
  hoje,
  mostrarCliente = false,
}: ListaCampanhasProps) {
  const colunasVisiveis =
    mostrarCliente && !colunas.includes("cliente") ? [...colunas, "cliente" as const] : colunas;
  const [pagina, setPagina] = useState(1);
  // `rascunho` é o que está nos campos; `filtro` é o que a lista aplica, e só muda em Buscar ou Limpar.
  const [rascunho, setRascunho] = useState<Filtro>(SEM_FILTRO);
  const [filtro, setFiltro] = useState<Filtro>(SEM_FILTRO);
  const [aberta, setAberta] = useState<Campanha | null>(null);
  // O Radix só devolve o foco ao DialogTrigger, e aqui o modal abre por estado: guardamos quem
  // tinha o foco (o botão do título) e devolvemos nós mesmos ao fechar.
  const retornoFoco = useRef<HTMLElement | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  const referencia = hoje ?? hojeIso();

  const visiveis = useMemo(
    () =>
      filtrarPorPeriodo(
        filtrarCampanhas(ordenarCampanhas(campanhas, referencia), filtro.termo),
        filtro.de,
        filtro.ate,
      ),
    [campanhas, referencia, filtro],
  );
  const intervaloOk = intervaloValido(rascunho.de, rascunho.ate);
  const filtrando = Boolean(filtro.termo.trim() || filtro.de || filtro.ate);
  const podeLimpar = filtrando || Boolean(rascunho.termo || rascunho.de || rascunho.ate);

  function buscar(evento: React.FormEvent) {
    evento.preventDefault();
    setFiltro(rascunho);
    setPagina(1);
  }

  function limpar() {
    setRascunho(SEM_FILTRO);
    setFiltro(SEM_FILTRO);
    setPagina(1);
  }

  const total = visiveis.length;
  const paginas = Math.max(1, Math.ceil(total / tamanhoPagina));
  const atual = Math.min(pagina, paginas);
  const inicio = (atual - 1) * tamanhoPagina;
  const fatia = visiveis.slice(inicio, inicio + tamanhoPagina);
  const imagens = useImagensCampanha(base, token, fatia);

  function irPara(proxima: number) {
    setPagina(Math.min(Math.max(proxima, 1), paginas));
    if (lista.current) lista.current.scrollTop = 0;
  }

  function celula(coluna: ColunaCampanha, campanha: Campanha) {
    switch (coluna) {
      case "titulo":
        return (
          <>
            {previa ? (
              <button
                type="button"
                data-abrir
                className="text-left font-semibold text-foreground underline-offset-2 hover:underline focus-visible:underline"
                onClick={(evento) => {
                  evento.stopPropagation();
                  retornoFoco.current = evento.currentTarget;
                  setAberta(campanha);
                }}
              >
                {campanha.titulo}
              </button>
            ) : (
              <span className="font-semibold text-foreground">{campanha.titulo}</span>
            )}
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
      case "folder": {
        const url = imagens[campanha.id];
        return url ? (
          <img src={url} alt={`Folder da campanha ${campanha.titulo}`} className="h-10 w-16 rounded object-cover" />
        ) : (
          <div className="flex h-10 w-16 items-center justify-center rounded bg-secondary text-xs text-muted-foreground">
            Sem folder
          </div>
        );
      }
      case "web":
        return campanha.exibirNaWeb ? "Sim" : "Não";
      case "cliente":
        return campanha.clienteNome ?? "—";
    }
  }

  return (
    <Card className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {busca ? (
        <form
          role="search"
          aria-label="Filtrar campanhas"
          noValidate
          onSubmit={buscar}
          className="flex shrink-0 flex-wrap items-end gap-3 px-4 pt-4 pb-1.25"
        >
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
              value={rascunho.termo}
              onChange={(evento) => setRascunho((atual) => ({ ...atual, termo: evento.target.value }))}
            />
          </div>
          <div className="flex w-44 max-w-full flex-col gap-1">
            <label htmlFor="campanhas-de" className="text-sm font-medium text-foreground">
              De
            </label>
            <input
              id="campanhas-de"
              type="date"
              style={controle}
              value={rascunho.de}
              onChange={(evento) => setRascunho((atual) => ({ ...atual, de: evento.target.value }))}
            />
          </div>
          <div className="flex w-44 max-w-full flex-col gap-1">
            <label htmlFor="campanhas-ate" className="text-sm font-medium text-foreground">
              Até
            </label>
            <input
              id="campanhas-ate"
              type="date"
              style={controle}
              aria-invalid={intervaloOk ? undefined : true}
              value={rascunho.ate}
              onChange={(evento) => setRascunho((atual) => ({ ...atual, ate: evento.target.value }))}
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="lg">
              Buscar
            </Button>
            <Button type="button" variant="outline" size="lg" disabled={!podeLimpar} onClick={limpar}>
              Limpar
            </Button>
          </div>
        </form>
      ) : null}
      {!intervaloOk ? (
        <p role="alert" className="shrink-0 px-4 pt-2 text-sm text-destructive">
          A data final não pode ser anterior à inicial.
        </p>
      ) : null}
      {filtro.termo.trim() ? (
        <p className="shrink-0 px-4 pt-2 text-sm text-muted-foreground">Resultados para “{filtro.termo.trim()}”.</p>
      ) : null}
      <div ref={lista} className="min-h-0 min-w-0 flex-1 overflow-auto">
        <Table className="w-max min-w-full">
          <TableCaption>{legenda}</TableCaption>
          <TableHeader>
            <TableRow>
              {colunasVisiveis.map((coluna) => (
                <TableHead key={coluna} scope="col">
                  {ROTULO_COLUNA[coluna]}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {fatia.length === 0 ? (
              <TableRow>
                <TableCell colSpan={colunasVisiveis.length} className="py-8 text-muted-foreground">
                  {filtrando ? "Nenhuma campanha encontrada." : vazio}
                </TableCell>
              </TableRow>
            ) : (
              fatia.map((campanha) => (
                <TableRow
                  key={campanha.id}
                  className={previa ? "cursor-pointer" : undefined}
                  onClick={
                    previa
                      ? (evento) => {
                          const botao = evento.currentTarget.querySelector<HTMLButtonElement>("button[data-abrir]");
                          botao?.focus();
                          retornoFoco.current = botao;
                          setAberta(campanha);
                        }
                      : undefined
                  }
                >
                  {colunasVisiveis.map((coluna) => (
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
      {previa ? (
        <Dialog
          open={aberta !== null}
          onOpenChange={(aberto) => {
            if (!aberto) setAberta(null);
          }}
        >
          <DialogContent
            onCloseAutoFocus={(evento) => {
              evento.preventDefault();
              retornoFoco.current?.focus();
            }}
          >
            <DialogTitle className="sr-only">Pré-visualização na web: {aberta?.titulo}</DialogTitle>
            <DialogDescription className="sr-only">Como a campanha aparece para o cidadão.</DialogDescription>
            {aberta && !aberta.exibirNaWeb ? (
              <p className="mb-3 text-sm font-medium text-foreground">Esta campanha não aparece na web.</p>
            ) : null}
            {aberta ? <CampanhaWeb campanha={aberta} imagemUrl={imagens[aberta.id] ?? null} /> : null}
          </DialogContent>
        </Dialog>
      ) : null}
    </Card>
  );
}
