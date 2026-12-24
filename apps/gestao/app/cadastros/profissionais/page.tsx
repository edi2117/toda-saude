"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  baixarFotoProfissional,
  listarPedidosSenha,
  listarProfissionais,
  type ResumoProfissional,
} from "@todasaude/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { garantirUsuarioDaSessao } from "./credencial";
import { esquecerToken } from "./sessao";
import { SEM_PERMISSAO, urlDaApiPublica, useSessao } from "./acesso";
import { rotuloSituacao } from "./formulario";

const COLUNAS = ["Foto", "Nome", "E-mail", "CBO", "Papel", "Conselho", "Unidade", "Situação"] as const;
const TAMANHO_PAGINA = 20;

const controle = {
  width: "100%",
  minHeight: 44,
  background: "#fff",
  border: "1px solid #cbd5e1",
  borderRadius: 10,
  padding: "10px 12px",
  boxSizing: "border-box" as const,
};

function varianteSituacao(situacao: string) {
  if (situacao === "ativo") return "success" as const;
  if (situacao === "convite_pendente") return "info" as const;
  return "default" as const;
}

function Avatar({ id, nome, temFoto, token }: { id: string; nome: string; temFoto: boolean; token: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!temFoto) {
      setUrl(null);
      return;
    }
    let ativo = true;
    let criada: string | null = null;
    void baixarFotoProfissional(urlDaApiPublica(), token, id).then((resposta) => {
      if (!ativo || !resposta.ok) return;
      criada = URL.createObjectURL(resposta.corpo);
      setUrl(criada);
    });
    return () => {
      ativo = false;
      if (criada) URL.revokeObjectURL(criada);
    };
  }, [id, temFoto, token]);

  const tamanho = { width: 40, height: 40, borderRadius: "50%" } as const;
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={`Foto de ${nome}`} width={40} height={40} style={{ ...tamanho, objectFit: "cover", display: "block" }} />;
  }
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const iniciais = ((partes[0]?.[0] ?? "?") + (partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? "") : "")).toUpperCase();
  return (
    <span
      aria-hidden="true"
      style={{
        ...tamanho,
        display: "grid",
        placeItems: "center",
        background: "#ccfbf1",
        color: "#0f766e",
        fontSize: 14,
        fontWeight: 700,
      }}
    >
      {iniciais}
    </span>
  );
}

export default function PaginaProfissionais() {
  const { sessao } = useSessao();
  const [ehAdmin, setEhAdmin] = useState(false);
  const [fichas, setFichas] = useState<ResumoProfissional[] | null>(null);
  const [aguardando, setAguardando] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [negado, setNegado] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [rascunho, setRascunho] = useState("");
  const [aplicada, setAplicada] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  const lista = useRef<HTMLDivElement>(null);
  const consulta = useRef(0);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void garantirUsuarioDaSessao().then((usuario) => {
      if (ativo) setEhAdmin(usuario?.perfil === "admin");
    });
    void listarProfissionais(urlDaApiPublica(), sessao.token).then((resposta) => {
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
    void listarPedidosSenha(urlDaApiPublica(), sessao.token).then((resposta) => {
      if (ativo && resposta.ok) setAguardando(resposta.corpo.aguardando);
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

  function irPara(proxima: number) {
    const destino = Math.min(Math.max(proxima, 1), paginas);
    setPagina(destino);
    if (lista.current) lista.current.scrollTop = 0;
  }

  async function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (buscando || sessao.estado !== "token") return;
    const token = sessao.token;
    const termo = rascunho.trim();
    const anterior = aplicada;
    const minha = ++consulta.current;
    setAplicada(termo);
    setPagina(1);
    setBuscando(true);
    if (lista.current) lista.current.scrollTop = 0;
    const resposta = await listarProfissionais(urlDaApiPublica(), token, termo);
    if (minha !== consulta.current) return;
    setBuscando(false);
    if (!resposta.ok) {
      setAplicada(anterior);
      setErro("Não foi possível buscar. A lista abaixo é a da consulta anterior.");
      return;
    }
    setFichas(resposta.corpo);
    setErro(null);
  }

  if (sessao.estado === "falha") return <p className="text-destructive" role="alert">Sessão inválida.</p>;
  if (negado) return <p className="text-destructive" role="alert">{SEM_PERMISSAO}</p>;
  if (sessao.estado !== "token" || fichas === null) {
    if (erro) return <p className="text-destructive" role="alert">{erro}</p>;
    return <p className="text-muted-foreground">Consultando a API…</p>;
  }

  return (
    <>
      <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">Profissionais</h1>
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="outline" size="lg">
            <Link href="/cadastros/profissionais/pedidos-senha">
              {aguardando === null ? "Pedidos de senha" : `Pedidos de senha (${aguardando})`}
            </Link>
          </Button>
          <Button asChild size="lg">
            <Link href="/cadastros/profissionais/novo">Novo profissional</Link>
          </Button>
        </div>
      </div>
      <Card className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <form onSubmit={buscar} className="flex shrink-0 flex-wrap items-end gap-3 px-4 pt-4 pb-1.25">
          <div className="flex w-64 max-w-full flex-col gap-1">
            <label htmlFor="busca" className="text-sm font-medium text-foreground">
              Busca
            </label>
            <input
              id="busca"
              name="q"
              autoComplete="off"
              maxLength={200}
              placeholder="Nome, CPF, unidade ou papel"
              style={controle}
              value={rascunho}
              onChange={(evento) => setRascunho(evento.target.value)}
            />
          </div>
          <Button type="submit" disabled={buscando}>
            Buscar
          </Button>
        </form>
        {aplicada ? (
          <p className="shrink-0 px-4 pt-2 text-sm text-muted-foreground">Resultados para “{aplicada}”.</p>
        ) : null}
        {erro ? <p className="shrink-0 px-4 pt-4 text-sm text-destructive" role="alert">{erro}</p> : null}
        <div ref={lista} className="min-h-0 min-w-0 flex-1 overflow-auto">
          <Table className="w-max min-w-full">
            <TableCaption>Lista de profissionais</TableCaption>
            <TableHeader>
              <TableRow>
                {COLUNAS.map((coluna) => (
                  <TableHead key={coluna} scope="col">{coluna}</TableHead>
                ))}
                {ehAdmin ? <TableHead scope="col">Cliente</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {fatia.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={ehAdmin ? COLUNAS.length + 1 : COLUNAS.length} className="py-8 text-muted-foreground">
                    {aplicada ? "Nenhum profissional encontrado." : "Nenhum profissional cadastrado."}
                  </TableCell>
                </TableRow>
              ) : (
                fatia.map((ficha) => (
                  <TableRow key={ficha.id}>
                    <TableCell>
                      <Avatar id={ficha.id} nome={ficha.nome} temFoto={ficha.temFoto} token={sessao.token} />
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/cadastros/profissionais/${ficha.id}`}
                        className="font-semibold text-primary underline-offset-4 hover:underline"
                      >
                        {ficha.nome}
                      </Link>
                    </TableCell>
                    <TableCell>{ficha.email}</TableCell>
                    <TableCell>{ficha.cbo}</TableCell>
                    <TableCell>{ficha.papel}</TableCell>
                    <TableCell>{ficha.conselho}</TableCell>
                    <TableCell>{ficha.unidade}</TableCell>
                    <TableCell>
                      <Badge variant={varianteSituacao(ficha.situacao)}>{rotuloSituacao(ficha.situacao)}</Badge>
                    </TableCell>
                    {ehAdmin ? <TableCell>{ficha.clienteNome ?? "—"}</TableCell> : null}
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
              <Button type="button" variant="outline" size="sm" disabled={atual === paginas} onClick={() => irPara(atual + 1)}>
                Próxima
              </Button>
            </nav>
          </CardFooter>
        ) : null}
      </Card>
    </>
  );
}
