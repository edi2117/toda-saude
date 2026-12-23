"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  alterarSituacaoPaciente,
  baixarFotoPaciente,
  listarPacientes,
  type Paciente,
} from "@todasaude/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardFooter } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mostrarAviso } from "../../aviso";
import { garantirUsuarioDaSessao } from "../profissionais/credencial";
import { esquecerToken } from "../profissionais/sessao";
import { urlDaApiPublica, useSessao } from "../profissionais/acesso";
import { calcularIdade, formatarCpf, formatarDataBr, formatarTelefone, iniciaisDoNome } from "./formato";

const TAMANHO_PAGINA = 20;
const SEM_PERMISSAO_PACIENTE = "Sem permissão para gerenciar pacientes.";

const CLASSE_CAMPO =
  "h-11 w-full rounded-lg border border-border bg-background px-3.5 text-sm text-foreground shadow-2xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

function AvatarPaciente({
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
    void baixarFotoPaciente(urlDaApiPublica(), token, id).then((resposta) => {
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
      {iniciaisDoNome(nome)}
    </div>
  );
}

export default function PaginaPacientes() {
  const { sessao } = useSessao();
  const [ehAdmin, setEhAdmin] = useState(false);
  const [pacientes, setPacientes] = useState<Paciente[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [negado, setNegado] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [rascunhoBusca, setRascunhoBusca] = useState("");
  const [rascunhoSituacao, setRascunhoSituacao] = useState<"" | "ativo" | "inativo">("");
  const [filtroAplicado, setFiltroAplicado] = useState<{ q: string; situacao: "" | "ativo" | "inativo" }>({
    q: "",
    situacao: "",
  });
  const [buscando, setBuscando] = useState(false);

  // Diálogo de confirmação de alteração de status (status-toggle spec)
  const [alvoStatus, setAlvoStatus] = useState<Paciente | null>(null);
  const [motivoInativacao, setMotivoInativacao] = useState("");
  const [alterandoStatus, setAlterandoStatus] = useState(false);

  const lista = useRef<HTMLDivElement>(null);
  const campoBusca = useRef<HTMLInputElement>(null);
  const consulta = useRef(0);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void garantirUsuarioDaSessao().then((usuario) => {
      if (ativo) setEhAdmin(usuario?.perfil === "admin");
    });
    void listarPacientes(urlDaApiPublica(), sessao.token).then((resposta) => {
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
      setPacientes(resposta.corpo);
    });
    return () => {
      ativo = false;
    };
  }, [sessao]);

  const total = pacientes?.length ?? 0;
  const paginas = Math.max(1, Math.ceil(total / TAMANHO_PAGINA));
  const atual = Math.min(pagina, paginas);
  const inicio = (atual - 1) * TAMANHO_PAGINA;
  const fatia = pacientes?.slice(inicio, inicio + TAMANHO_PAGINA) ?? [];
  const filtrando = Boolean(filtroAplicado.q || filtroAplicado.situacao);
  const podeLimpar = filtrando || Boolean(rascunhoBusca.trim() || rascunhoSituacao);

  function irPara(proxima: number) {
    setPagina(Math.min(Math.max(proxima, 1), paginas));
    if (lista.current) lista.current.scrollTop = 0;
  }

  async function consultar(q: string, situacao: "" | "ativo" | "inativo") {
    if (sessao.estado !== "token") return;
    const anterior = filtroAplicado;
    const minha = ++consulta.current;
    setFiltroAplicado({ q, situacao });
    setPagina(1);
    setBuscando(true);
    if (lista.current) lista.current.scrollTop = 0;
    const resposta = await listarPacientes(urlDaApiPublica(), sessao.token, { q, situacao });
    if (minha !== consulta.current) return;
    setBuscando(false);
    if (!resposta.ok) {
      if (resposta.status === 401) {
        esquecerToken();
        setErro("Sessão inválida.");
        return;
      }
      setFiltroAplicado(anterior);
      setErro("Não foi possível buscar. A lista abaixo é da consulta anterior.");
      return;
    }
    setPacientes(resposta.corpo);
    setErro(null);
  }

  function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (buscando) return;
    void consultar(rascunhoBusca.trim(), rascunhoSituacao);
  }

  function limpar() {
    if (buscando) return;
    setRascunhoBusca("");
    setRascunhoSituacao("");
    if (filtrando) void consultar("", "");
    else setPagina(1);
    campoBusca.current?.focus();
  }

  async function confirmarAlteracaoStatus() {
    if (!alvoStatus || sessao.estado !== "token") return;
    const novaSituacao = alvoStatus.situacao === "ativo" ? "inativo" : "ativo";
    setAlterandoStatus(true);
    const resposta = await alterarSituacaoPaciente(urlDaApiPublica(), sessao.token, alvoStatus.id, {
      situacao: novaSituacao,
      motivo: novaSituacao === "inativo" ? motivoInativacao.trim() || null : null,
    });
    setAlterandoStatus(false);
    if (!resposta.ok) {
      mostrarAviso(resposta.mensagem || "Não foi possível alterar o status");
      setAlvoStatus(null);
      return;
    }
    setPacientes((atuais) =>
      atuais ? atuais.map((p) => (p.id === resposta.corpo.id ? resposta.corpo : p)) : atuais,
    );
    mostrarAviso(
      novaSituacao === "ativo" ? "Paciente ativado com sucesso." : "Paciente desativado com sucesso.",
    );
    setAlvoStatus(null);
    setMotivoInativacao("");
  }

  if (sessao.estado === "falha") return <p className="text-destructive" role="alert">Sessão inválida.</p>;
  if (negado) return <p className="text-destructive" role="alert">{SEM_PERMISSAO_PACIENTE}</p>;
  if (sessao.estado !== "token" || pacientes === null) {
    if (erro) return <p className="text-destructive" role="alert">{erro}</p>;
    return <p className="text-muted-foreground">Consultando a API…</p>;
  }

  return (
    <>
      <div className="mb-5 flex shrink-0 flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Pacientes</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {total === 0
              ? filtrando
                ? "Nenhum paciente encontrado para o filtro aplicado"
                : "Nenhum paciente cadastrado"
              : `${total} ${total === 1 ? "paciente" : "pacientes"} ${filtrando ? "encontrado(s)" : "cadastrado(s)"}`}
          </p>
        </div>
        <Button asChild size="lg">
          <Link href="/cadastros/pacientes/novo">Novo paciente</Link>
        </Button>
      </div>

      <Card className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-end justify-between gap-3 border-b border-border/70 bg-muted/20 px-5 py-4">
          <form
            role="search"
            aria-label="Filtrar pacientes"
            onSubmit={buscar}
            className="flex flex-1 flex-wrap items-end gap-3"
          >
            <div className="flex w-full max-w-md flex-col gap-1.5 sm:w-80 md:w-96">
              <label htmlFor="busca-pacientes" className="text-sm font-medium text-foreground">
                Busca
              </label>
              <input
                ref={campoBusca}
                id="busca-pacientes"
                name="q"
                type="search"
                autoComplete="off"
                maxLength={200}
                placeholder="Nome, CPF, CNS, e-mail ou convênio…"
                className={CLASSE_CAMPO}
                value={rascunhoBusca}
                onChange={(e) => setRascunhoBusca(e.target.value)}
              />
            </div>

            <div className="flex w-44 flex-col gap-1.5">
              <label htmlFor="situacao-pacientes" className="text-sm font-medium text-foreground">
                Status
              </label>
              <select
                id="situacao-pacientes"
                className={CLASSE_CAMPO}
                value={rascunhoSituacao}
                onChange={(e) => setRascunhoSituacao(e.target.value as "" | "ativo" | "inativo")}
              >
                <option value="">Todos</option>
                <option value="ativo">Ativos</option>
                <option value="inativo">Inativos</option>
              </select>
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
            <div className="flex flex-wrap items-center gap-2 self-center">
              {filtroAplicado.q ? <Badge variant="info">Busca: “{filtroAplicado.q}”</Badge> : null}
              {filtroAplicado.situacao ? (
                <Badge variant="default">
                  Status: {filtroAplicado.situacao === "ativo" ? "Ativos" : "Inativos"}
                </Badge>
              ) : null}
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
            <TableCaption>Lista de pacientes</TableCaption>
            <TableHeader className="z-10 shadow-2xs">
              <TableRow className="bg-muted/30">
                <TableHead scope="col" className="w-16">Foto</TableHead>
                <TableHead scope="col" className="min-w-52">Paciente</TableHead>
                {ehAdmin ? <TableHead scope="col" className="min-w-40">Cliente</TableHead> : null}
                <TableHead scope="col" className="w-40">CPF / CNS</TableHead>
                <TableHead scope="col" className="min-w-48">Contato</TableHead>
                <TableHead scope="col" className="min-w-44">Cidade / Unidade</TableHead>
                <TableHead scope="col" className="min-w-44">Convênio</TableHead>
                <TableHead scope="col" className="w-28">Status</TableHead>
                <TableHead scope="col" className="w-28 text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {fatia.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={ehAdmin ? 9 : 8} className="py-14 text-center">
                    <p className="text-base font-medium text-foreground">
                      {filtrando ? "Nenhum paciente encontrado." : "Nenhum paciente cadastrado."}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {filtrando
                        ? "Ajuste a busca ou limpe o filtro para listar todos os pacientes."
                        : "Cadastre o primeiro paciente para iniciar o acompanhamento."}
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
                fatia.map((paciente) => {
                  const idade = calcularIdade(paciente.nascimento);
                  const ativo = paciente.situacao === "ativo";
                  return (
                    <TableRow key={paciente.id}>
                      <TableCell className="py-2.5">
                        <AvatarPaciente
                          id={paciente.id}
                          nome={paciente.nome}
                          temFoto={Boolean(paciente.fotoChave)}
                          token={sessao.token}
                        />
                      </TableCell>
                      <TableCell className="whitespace-normal py-3">
                        <Link
                          href={`/cadastros/pacientes/${paciente.id}`}
                          className="font-semibold text-primary underline-offset-4 hover:underline"
                        >
                          {paciente.nome}
                        </Link>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {formatarDataBr(paciente.nascimento)}
                          {idade !== null ? ` · ${idade} anos` : ""}
                          {paciente.tipoSanguineo ? ` · Tipo ${paciente.tipoSanguineo}` : ""}
                        </span>
                      </TableCell>
                      {ehAdmin ? (
                        <TableCell className="whitespace-normal py-3 text-foreground/90">
                          {paciente.clienteNome ?? "—"}
                        </TableCell>
                      ) : null}
                      <TableCell className="whitespace-nowrap py-3 tabular-nums">
                        <span className="block font-medium text-foreground/90">{formatarCpf(paciente.cpf)}</span>
                        {paciente.cns ? (
                          <span className="mt-0.5 block text-xs text-muted-foreground">CNS {paciente.cns}</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-normal py-3">
                        <span className="block tabular-nums text-foreground/90">
                          {formatarTelefone(paciente.telefone)}
                        </span>
                        <span className="mt-0.5 block break-all text-xs text-muted-foreground">{paciente.email}</span>
                      </TableCell>
                      <TableCell className="whitespace-normal py-3">
                        <span className="block text-foreground/90">
                          {paciente.municipio}
                          {paciente.uf ? `/${paciente.uf}` : ""}
                        </span>
                        {paciente.unidadeNome ? (
                          <span className="mt-0.5 block text-xs text-muted-foreground">{paciente.unidadeNome}</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-normal py-3">
                        {paciente.convenio ? (
                          <>
                            <span className="block text-sm font-medium text-foreground/90">
                              {paciente.convenio.plano}
                            </span>
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              Carteira {paciente.convenio.numeroCarteira}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs italic text-muted-foreground">Sem convênio</span>
                        )}
                      </TableCell>
                      <TableCell className="py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setMotivoInativacao("");
                            setAlvoStatus(paciente);
                          }}
                          className={
                            ativo
                              ? "inline-flex h-7 items-center rounded-full border border-emerald-600/30 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-500/25"
                              : "inline-flex h-7 items-center rounded-full border border-border bg-muted px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted/80"
                          }
                        >
                          {ativo ? "Ativo" : "Inativo"}
                        </button>
                      </TableCell>
                      <TableCell className="py-3 text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/cadastros/pacientes/${paciente.id}`}>Ver ficha</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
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

      <Dialog
        open={alvoStatus !== null}
        onOpenChange={(aberto) => {
          if (!aberto && !alterandoStatus) setAlvoStatus(null);
        }}
      >
        <DialogContent>
          <DialogTitle className="text-lg font-semibold text-foreground">
            {alvoStatus?.situacao === "ativo" ? "Desativar paciente?" : "Ativar paciente?"}
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted-foreground">
            {alvoStatus?.situacao === "ativo"
              ? `O acesso de ${alvoStatus.nome} ao sistema será bloqueado. Deseja continuar?`
              : `O acesso de ${alvoStatus?.nome ?? ""} ao sistema será liberado. Deseja continuar?`}
          </DialogDescription>

          {alvoStatus?.situacao === "ativo" ? (
            <div className="mt-4">
              <label htmlFor="motivo-inativacao" className="mb-1.5 block text-sm font-medium text-foreground">
                Motivo da desativação (opcional)
              </label>
              <input
                id="motivo-inativacao"
                maxLength={240}
                placeholder="Ex.: Mudança de município, duplicidade…"
                className={CLASSE_CAMPO}
                value={motivoInativacao}
                onChange={(e) => setMotivoInativacao(e.target.value)}
              />
            </div>
          ) : null}

          <div className="mt-5 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={alterandoStatus}
              onClick={() => setAlvoStatus(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant={alvoStatus?.situacao === "ativo" ? "destructive" : "default"}
              disabled={alterandoStatus}
              onClick={() => void confirmarAlteracaoStatus()}
            >
              {alterandoStatus ? "Salvando…" : "Sim, confirmar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
