"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { baixarFotoUnidade, listarUnidades, type Unidade } from "@todasaude/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { garantirUsuarioDaSessao } from "../profissionais/credencial";
import { esquecerToken } from "../profissionais/sessao";
import { SEM_PERMISSAO, urlDaApiPublica, useSessao } from "../profissionais/acesso";

const TAMANHO_PAGINA = 20;

const CLASSE_CAMPO_BUSCA =
  "h-11 w-full rounded-lg border border-border bg-background px-3.5 text-sm text-foreground shadow-2xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

function FotoUnidade({
  id,
  nome,
  fotoChave,
  token,
}: {
  id: string;
  nome: string;
  fotoChave: string | null;
  token: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!fotoChave) {
      setUrl(null);
      return;
    }
    let ativo = true;
    let criada: string | null = null;
    void baixarFotoUnidade(urlDaApiPublica(), token, id).then((resposta) => {
      if (!ativo || !resposta.ok) return;
      criada = URL.createObjectURL(resposta.corpo);
      setUrl(criada);
    });
    return () => {
      ativo = false;
      if (criada) URL.revokeObjectURL(criada);
    };
  }, [id, fotoChave, token]);

  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={`Foto de ${nome}`}
        width={56}
        height={40}
        className="h-10 w-14 rounded-md border border-border object-cover shadow-2xs"
      />
    );
  }
  return (
    <div className="flex h-10 w-14 items-center justify-center rounded-md border border-dashed border-border bg-muted/50 text-[11px] font-medium text-muted-foreground">
      Sem foto
    </div>
  );
}

export default function PaginaUnidades() {
  const { sessao } = useSessao();
  const [ehAdmin, setEhAdmin] = useState(false);
  const [fichas, setFichas] = useState<Unidade[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [negado, setNegado] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [rascunho, setRascunho] = useState("");
  const [aplicada, setAplicada] = useState<string>("");
  const [buscando, setBuscando] = useState(false);
  const lista = useRef<HTMLDivElement>(null);
  const campoBusca = useRef<HTMLInputElement>(null);
  const consulta = useRef(0);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void garantirUsuarioDaSessao().then((usuario) => {
      if (ativo) setEhAdmin(usuario?.perfil === "admin");
    });
    void listarUnidades(urlDaApiPublica(), sessao.token).then((resposta) => {
      if (!ativo) return;
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          setErro("Sessão inválida.");
          return;
        }
        if (resposta.status === 403) setNegado(true);
        else setErro(resposta.mensagem);
        return;
      }
      setFichas(resposta.corpo);
    });
    return () => {
      ativo = false;
    };
  }, [sessao]);

  const total = fichas?.length ?? 0;
  const paginas = Math.max(1, Math.ceil(total / TAMANHO_PAGINA));
  const atual = Math.min(pagina, paginas);
  const inicio = (atual - 1) * TAMANHO_PAGINA;
  const fatia = fichas?.slice(inicio, inicio + TAMANHO_PAGINA) ?? [];
  const filtrando = Boolean(aplicada);
  const podeLimpar = filtrando || Boolean(rascunho.trim());

  function irPara(proxima: number) {
    const destino = Math.min(Math.max(proxima, 1), paginas);
    setPagina(destino);
    if (lista.current) lista.current.scrollTop = 0;
  }

  async function consultar(termo: string) {
    if (sessao.estado !== "token") return;
    const token = sessao.token;
    const anterior = aplicada;
    const minha = ++consulta.current;
    setAplicada(termo);
    setPagina(1);
    setBuscando(true);
    if (lista.current) lista.current.scrollTop = 0;
    const resposta = await listarUnidades(urlDaApiPublica(), token, termo || undefined);
    if (minha !== consulta.current) return;
    setBuscando(false);
    if (!resposta.ok) {
      if (resposta.status === 401) {
        esquecerToken();
        setErro("Sessão inválida.");
        return;
      }
      setAplicada(anterior);
      setErro("Não foi possível buscar. A lista abaixo é da consulta anterior.");
      return;
    }
    setFichas(resposta.corpo);
    setErro(null);
  }

  function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (buscando) return;
    void consultar(rascunho.trim());
  }

  function limpar() {
    if (buscando) return;
    setRascunho("");
    if (filtrando) {
      void consultar("");
    } else {
      setPagina(1);
    }
    campoBusca.current?.focus();
  }

  if (sessao.estado === "falha") return <p className="text-destructive" role="alert">Sessão inválida.</p>;
  if (negado) return <p className="text-destructive" role="alert">{SEM_PERMISSAO}</p>;
  if (sessao.estado !== "token" || fichas === null) {
    if (erro) return <p className="text-destructive" role="alert">{erro}</p>;
    return <p className="text-muted-foreground">Consultando a API…</p>;
  }

  const resumoContagem =
    total === 0
      ? filtrando
        ? `Nenhuma unidade encontrada para “${aplicada}”`
        : "Nenhuma unidade cadastrada"
      : total === 1
        ? filtrando
          ? `1 unidade encontrada para “${aplicada}”`
          : "1 unidade cadastrada"
        : filtrando
          ? `${total} unidades encontradas para “${aplicada}”`
          : `${total} unidades cadastradas`;

  return (
    <>
      <div className="mb-5 flex shrink-0 flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Unidades</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{resumoContagem}</p>
        </div>
        <Button asChild size="lg">
          <Link href="/cadastros/unidades/novo">Nova unidade</Link>
        </Button>
      </div>

      <Card className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-end justify-between gap-3 border-b border-border/70 bg-muted/20 px-5 py-4">
          <form
            role="search"
            aria-label="Filtrar unidades"
            onSubmit={buscar}
            className="flex flex-1 flex-wrap items-end gap-3"
          >
            <div className="flex w-full max-w-md flex-col gap-1.5 sm:w-80 md:w-96">
              <label htmlFor="busca" className="text-sm font-medium text-foreground">
                Buscar por nome
              </label>
              <input
                ref={campoBusca}
                id="busca"
                name="q"
                type="search"
                autoComplete="off"
                maxLength={200}
                placeholder="Ex.: UBS, USF, Policlínica, São João…"
                className={CLASSE_CAMPO_BUSCA}
                value={rascunho}
                onChange={(evento) => setRascunho(evento.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" size="lg" disabled={buscando}>
                {buscando ? "Buscando…" : "Buscar"}
              </Button>
              <Button type="button" variant="outline" size="lg" disabled={!podeLimpar || buscando} onClick={limpar}>
                Limpar
              </Button>
            </div>
          </form>
          {filtrando ? (
            <div className="flex items-center gap-2 self-center">
              <Badge variant="info">Filtro: “{aplicada}”</Badge>
            </div>
          ) : null}
        </div>

        {erro ? (
          <p className="shrink-0 border-b border-destructive/20 bg-destructive/5 px-5 py-2.5 text-sm text-destructive" role="alert">
            {erro}
          </p>
        ) : null}

        <div ref={lista} className="min-h-0 min-w-0 flex-1 overflow-auto">
          <Table className="w-full">
            <TableCaption>Lista de unidades</TableCaption>
            <TableHeader className="z-10 shadow-2xs">
              <TableRow className="bg-muted/30">
                <TableHead scope="col" className="w-20">Foto</TableHead>
                <TableHead scope="col" className="min-w-48">Nome</TableHead>
                {ehAdmin ? <TableHead scope="col" className="min-w-40">Cliente</TableHead> : null}
                <TableHead scope="col" className="min-w-56">Endereço</TableHead>
                <TableHead scope="col" className="w-36">Telefone</TableHead>
                <TableHead scope="col" className="min-w-48">E-mail</TableHead>
                <TableHead scope="col" className="min-w-44">Horário</TableHead>
                <TableHead scope="col" className="min-w-44">Responsável</TableHead>
                <TableHead scope="col" className="w-24 text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {fatia.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={ehAdmin ? 9 : 8} className="py-14 text-center">
                    <p className="text-base font-medium text-foreground">
                      {filtrando ? "Nenhuma unidade encontrada." : "Nenhuma unidade cadastrada."}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {filtrando
                        ? "Tente buscar por outro termo ou limpe o filtro para ver todas as unidades."
                        : "Cadastre a primeira unidade de saúde para começar."}
                    </p>
                    {filtrando ? (
                      <div className="mt-4">
                        <Button type="button" variant="outline" size="sm" onClick={limpar}>
                          Limpar filtro
                        </Button>
                      </div>
                    ) : null}
                  </TableCell>
                </TableRow>
              ) : (
                fatia.map((unidade) => (
                  <TableRow key={unidade.id} className="group">
                    <TableCell className="py-2.5">
                      <FotoUnidade
                        id={unidade.id}
                        nome={unidade.nome}
                        fotoChave={unidade.fotoChave}
                        token={sessao.token}
                      />
                    </TableCell>
                    <TableCell className="whitespace-normal py-3">
                      <Link
                        href={`/cadastros/unidades/${unidade.id}`}
                        className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:underline"
                      >
                        {unidade.nome}
                      </Link>
                    </TableCell>
                    {ehAdmin ? (
                      <TableCell className="whitespace-normal py-3 text-foreground/90">
                        {unidade.clienteNome ?? "—"}
                      </TableCell>
                    ) : null}
                    <TableCell className="whitespace-normal py-3 text-foreground/90">
                      {unidade.endereco}
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-3 tabular-nums text-foreground/90">
                      {unidade.telefone}
                    </TableCell>
                    <TableCell className="whitespace-normal break-all py-3 text-muted-foreground">
                      {unidade.email}
                    </TableCell>
                    <TableCell className="whitespace-normal py-3 text-foreground/90">
                      {unidade.horarioDeFuncionamento}
                    </TableCell>
                    <TableCell className="whitespace-normal py-3">
                      {unidade.responsavel ? (
                        <span className="text-foreground/90">{unidade.responsavel}</span>
                      ) : (
                        <span className="text-xs italic text-muted-foreground">Não informado</span>
                      )}
                    </TableCell>
                    <TableCell className="py-3 text-right">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/cadastros/unidades/${unidade.id}`}>Editar</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {total > 0 ? (
          <CardFooter className="shrink-0 flex-wrap justify-between gap-3 border-t border-border bg-muted/15 px-5 py-3">
            <p className="text-sm text-muted-foreground">
              Mostrando <strong className="font-medium text-foreground">{inicio + 1}–{inicio + fatia.length}</strong> de{" "}
              <strong className="font-medium text-foreground">{total}</strong>
              {paginas > 1 ? ` · Página ${atual} de ${paginas}` : ""}
            </p>
            {paginas > 1 ? (
              <nav aria-label="Paginação" className="flex flex-wrap items-center gap-1.5">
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
    </>
  );
}
