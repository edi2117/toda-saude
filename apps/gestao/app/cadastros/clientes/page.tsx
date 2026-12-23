"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { baixarFotoCliente, listarClientes, type Cliente } from "@todasaude/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { garantirUsuarioDaSessao } from "../profissionais/credencial";
import { esquecerToken } from "../profissionais/sessao";
import { SEM_PERMISSAO, urlDaApiPublica, useSessao } from "../profissionais/acesso";

const TAMANHO_PAGINA = 20;

const TIPOS: Record<Cliente["tipo"], string> = {
  municipio: "Município",
  condominio: "Condomínio",
  empresa: "Empresa",
  associacao: "Associação",
};

function AvatarCliente({
  id,
  nome,
  temFoto,
  token,
}: {
  id: string;
  nome: string;
  temFoto: boolean;
  token: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!temFoto) {
      setUrl(null);
      return;
    }
    let ativo = true;
    let criada: string | null = null;
    void baixarFotoCliente(urlDaApiPublica(), token, id).then((resposta) => {
      if (!ativo || !resposta.ok) return;
      criada = URL.createObjectURL(resposta.corpo);
      setUrl(criada);
    });
    return () => {
      ativo = false;
      if (criada) URL.revokeObjectURL(criada);
    };
  }, [id, temFoto, token]);

  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={`Foto de ${nome}`}
        width={40}
        height={40}
        className="h-10 w-10 rounded-full border border-border object-cover shadow-2xs"
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/12 text-xs font-bold text-primary"
    >
      {nome.trim().slice(0, 1).toUpperCase() || "?"}
    </div>
  );
}

export default function PaginaClientes() {
  const { sessao } = useSessao();
  const [ehAdmin, setEhAdmin] = useState(false);
  const [fichas, setFichas] = useState<Cliente[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [negado, setNegado] = useState(false);
  const [pagina, setPagina] = useState(1);
  const lista = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void garantirUsuarioDaSessao().then((usuario) => {
      if (ativo) setEhAdmin(usuario?.perfil === "admin");
    });
    void listarClientes(urlDaApiPublica(), sessao.token).then((resposta) => {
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

  function irPara(proxima: number) {
    const destino = Math.min(Math.max(proxima, 1), paginas);
    setPagina(destino);
    if (lista.current) lista.current.scrollTop = 0;
  }

  if (sessao.estado === "falha") return <p className="text-destructive" role="alert">Sessão inválida.</p>;
  if (negado) return <p className="text-destructive" role="alert">{SEM_PERMISSAO}</p>;
  if (sessao.estado !== "token" || fichas === null) {
    if (erro) return <p className="text-destructive" role="alert">{erro}</p>;
    return <p className="text-muted-foreground">Consultando a API…</p>;
  }

  const resumoContagem =
    total === 0
      ? "Nenhum cliente cadastrado"
      : total === 1
        ? "1 cliente cadastrado"
        : `${total} clientes cadastrados`;

  return (
    <>
      <div className="mb-5 flex shrink-0 flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Clientes</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{resumoContagem}</p>
        </div>
        {ehAdmin ? (
          <Button asChild size="lg">
            <Link href="/cadastros/clientes/novo">Novo cliente</Link>
          </Button>
        ) : null}
      </div>

      <Card className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div ref={lista} className="min-h-0 flex-1 overflow-auto">
          <Table>
            <TableCaption className="sr-only">Lista de clientes</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead className="w-14">Foto</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Telefone</TableHead>
                <TableHead>E-mail</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {fatia.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                    Nenhum cliente nesta página.
                  </TableCell>
                </TableRow>
              ) : (
                fatia.map((cliente) => (
                  <TableRow key={cliente.id}>
                    <TableCell>
                      <AvatarCliente
                        id={cliente.id}
                        nome={cliente.nome}
                        temFoto={Boolean(cliente.fotoChave)}
                        token={sessao.token}
                      />
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/cadastros/clientes/${cliente.id}`}
                        className="font-medium text-foreground underline-offset-2 hover:underline"
                      >
                        {cliente.nome}
                      </Link>
                    </TableCell>
                    <TableCell>{TIPOS[cliente.tipo] ?? cliente.tipo}</TableCell>
                    <TableCell>{cliente.telefone ?? "—"}</TableCell>
                    <TableCell>{cliente.email ?? "—"}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {paginas > 1 ? (
          <CardFooter className="flex shrink-0 items-center justify-between gap-3 border-t border-border/70 py-3">
            <p className="text-sm text-muted-foreground">
              Página {atual} de {paginas}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={atual <= 1} onClick={() => irPara(atual - 1)}>
                Anterior
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={atual >= paginas}
                onClick={() => irPara(atual + 1)}
              >
                Próxima
              </Button>
            </div>
          </CardFooter>
        ) : null}
      </Card>
    </>
  );
}
