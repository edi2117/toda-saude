"use client";

import { useEffect, useRef, useState } from "react";
import {
  aprovarPedidoSenha,
  listarPedidosSenha,
  marcarPedidoSuspeito,
  type PedidoSenha,
} from "@todasaude/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { urlDaApiPublica, useSessao } from "../acesso";
import { garantirUsuarioDaSessao } from "../credencial";
import { esquecerToken } from "../sessao";

const ANTES_DO_CLIENTE = ["Nome", "E-mail", "Unidade"] as const;
const DEPOIS_DO_CLIENTE = [
  "Último pedido",
  "Vezes",
  "Origem (endereço de rede)",
  "Suspeitos antes",
  "Situação",
  "Conferência",
  "Decidido por",
  "Concluído em",
  "Ações",
] as const;
const LIMITE_DA_LISTA = 200;
const SEM_RESPOSTA = "A API ainda não respondeu.";
const URL_ATENDIMENTO = `${process.env.NEXT_PUBLIC_ATENDIMENTO_URL ?? "http://localhost:3012"}/entrar`;

const SITUACOES = {
  aberto: { rotulo: "Aberto", variante: "info" },
  aprovado: { rotulo: "Aprovado", variante: "success" },
  suspeito: { rotulo: "Suspeito", variante: "default" },
  concluido: { rotulo: "Concluído", variante: "default" },
} as const;

function dataHora(iso: string | null) {
  return iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
}

function Origem({ pedido }: { pedido: PedidoSenha }) {
  const { primeiraOrigem, ultimaOrigem } = pedido;
  return (
    <>
      <p>{ultimaOrigem ?? "—"}</p>
      {primeiraOrigem && primeiraOrigem !== ultimaOrigem ? (
        <>
          <p className="text-muted-foreground">primeira: {primeiraOrigem}</p>
          <p className="mt-1">Pedidos de redes diferentes. Confirme com o profissional se foi ele.</p>
        </>
      ) : null}
    </>
  );
}

export default function PaginaPedidosSenha() {
  const { sessao } = useSessao();
  const [ehAdmin, setEhAdmin] = useState(false);
  const [pedidos, setPedidos] = useState<PedidoSenha[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [gerada, setGerada] = useState<{ pedidoId: string; nome: string; senha: string } | null>(null);
  const [conferencias, setConferencias] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const seguindo = useRef(false);

  function mostrarFalha(falha: { status: number; mensagem: string }) {
    if (falha.status === 401) {
      esquecerToken();
      setErro("Sessão inválida.");
    } else setErro(falha.mensagem);
  }

  async function carregar(token: string) {
    try {
      const resposta = await listarPedidosSenha(urlDaApiPublica(), token);
      if (resposta.ok) setPedidos(resposta.corpo.pedidos);
      else mostrarFalha(resposta);
    } catch {
      setErro(SEM_RESPOSTA);
    }
  }

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void garantirUsuarioDaSessao().then((usuario) => {
      if (ativo) setEhAdmin(usuario?.perfil === "admin");
    });
    void carregar(sessao.token);
    return () => {
      ativo = false;
    };
  }, [sessao]);

  // Um envio por vez na página: a senha aparece uma vez só, e outra aprovação a cobriria.
  async function enviar(acao: (token: string) => Promise<void>) {
    if (sessao.estado !== "token" || seguindo.current) return;
    seguindo.current = true;
    setEnviando(true);
    setErro(null);
    setAviso(null);
    try {
      await acao(sessao.token);
    } catch {
      setErro(SEM_RESPOSTA);
    } finally {
      // Recarrega também na falha: o pedido pode ter ficado com a senha incerta ou já decidido.
      await carregar(sessao.token);
      setEnviando(false);
      seguindo.current = false;
    }
  }

  function aprovar(pedido: PedidoSenha) {
    return enviar(async (token) => {
      // Gerar outra senha para a mesma pessoa invalida a que está na tela.
      setGerada((atual) => (atual?.pedidoId === pedido.id ? null : atual));
      const resposta = await aprovarPedidoSenha(urlDaApiPublica(), token, pedido.id, conferencias[pedido.id] ?? "");
      if (!resposta.ok) {
        mostrarFalha(resposta);
        return;
      }
      setGerada({ pedidoId: pedido.id, nome: pedido.nome, senha: resposta.corpo.senhaTemporaria });
      setConferencias((atuais) => ({ ...atuais, [pedido.id]: "" }));
    });
  }

  function marcarSuspeito(pedido: PedidoSenha) {
    return enviar(async (token) => {
      const resposta = await marcarPedidoSuspeito(urlDaApiPublica(), token, pedido.id);
      if (!resposta.ok) {
        mostrarFalha(resposta);
        return;
      }
      setAviso("Pedido marcado como suspeito. Fale com a unidade do profissional antes de aprovar um novo pedido dele.");
    });
  }

  if (sessao.estado === "falha") return <p className="text-destructive" role="alert">Sessão inválida.</p>;
  if (sessao.estado !== "token" || pedidos === null) {
    if (erro) return <p className="text-destructive" role="alert">{erro}</p>;
    return <p className="text-muted-foreground">Consultando a API…</p>;
  }

  const colunas = [...ANTES_DO_CLIENTE, ...(ehAdmin ? ["Cliente"] : []), ...DEPOIS_DO_CLIENTE];

  return (
    <>
      <div className="mb-4 shrink-0">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">Pedidos de senha</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Quem ainda não concluiu o convite não aparece aqui. Gere a senha na ficha do profissional.
        </p>
      </div>
      {gerada ? (
        <Card className="mb-4 max-w-lg shrink-0 border-primary/30 bg-primary/5 p-5" role="status">
          <p className="text-sm font-medium text-foreground">Senha temporária de {gerada.nome}</p>
          <p className="mt-3 rounded-lg border border-border bg-background px-4 py-3 font-mono text-lg tracking-wide">
            {gerada.senha}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Esta senha não aparece de novo. Entregue pessoalmente ao profissional, depois de conferir o documento com foto.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{URL_ATENDIMENTO}</p>
        </Card>
      ) : null}
      {aviso ? <p className="mb-4 shrink-0 text-sm text-foreground" role="status">{aviso}</p> : null}
      {erro ? <p className="mb-4 shrink-0 text-sm text-destructive" role="alert">{erro}</p> : null}
      <Card className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {pedidos.length >= LIMITE_DA_LISTA ? (
          <p className="shrink-0 px-4 pt-4 text-sm text-muted-foreground">A lista mostra até 200 pedidos.</p>
        ) : null}
        <div className="min-h-0 min-w-0 flex-1 overflow-auto">
          <Table className="w-max min-w-full">
            <TableCaption>Lista de pedidos de senha</TableCaption>
            <TableHeader>
              <TableRow>
                {colunas.map((coluna) => (
                  <TableHead key={coluna} scope="col">{coluna}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pedidos.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={colunas.length} className="py-8 text-muted-foreground">
                    Nenhum pedido de senha.
                  </TableCell>
                </TableRow>
              ) : (
                pedidos.map((pedido) => {
                  const situacao = SITUACOES[pedido.situacao];
                  const campo = `conferencia-${pedido.id}`;
                  return (
                    <TableRow key={pedido.id}>
                      <TableCell className="font-semibold">{pedido.nome}</TableCell>
                      <TableCell>{pedido.email}</TableCell>
                      <TableCell>{pedido.unidade}</TableCell>
                      {ehAdmin ? <TableCell>{pedido.clienteNome}</TableCell> : null}
                      <TableCell>{dataHora(pedido.ultimoPedidoEm)}</TableCell>
                      <TableCell>{pedido.vezes}</TableCell>
                      <TableCell className="max-w-64 whitespace-normal">
                        <Origem pedido={pedido} />
                      </TableCell>
                      <TableCell>{pedido.suspeitosAntes}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Badge variant={situacao.variante}>{situacao.rotulo}</Badge>
                          {pedido.pediuDeNovo ? <Badge variant="info">Pediu de novo</Badge> : null}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-64 whitespace-normal break-words">{pedido.conferencia ?? "—"}</TableCell>
                      <TableCell>
                        <p>{pedido.decididoPor ?? "—"}</p>
                        {pedido.decididoEm ? (
                          <p className="text-muted-foreground">{dataHora(pedido.decididoEm)}</p>
                        ) : null}
                      </TableCell>
                      <TableCell>{dataHora(pedido.concluidoEm)}</TableCell>
                      <TableCell className="whitespace-normal">
                        {pedido.senhaIncerta ? (
                          <p className="mb-2 text-destructive">A senha pode ter mudado. Gere de novo.</p>
                        ) : null}
                        {pedido.situacao === "aberto" || pedido.situacao === "aprovado" ? (
                          <div className="flex w-96 flex-col gap-2">
                            <label htmlFor={campo} className="font-medium text-foreground">
                              Como conferiu a identidade
                            </label>
                            <input
                              id={campo}
                              autoComplete="off"
                              maxLength={200}
                              aria-describedby={`${campo}-dica`}
                              className="min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2"
                              disabled={enviando}
                              value={conferencias[pedido.id] ?? ""}
                              onChange={(evento) => {
                                const texto = evento.target.value;
                                setConferencias((atuais) => ({ ...atuais, [pedido.id]: texto }));
                              }}
                            />
                            <p id={`${campo}-dica`} className="text-muted-foreground">
                              Ex.: documento com foto, conferido na unidade. Não escreva o número do documento.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <Button type="button" size="sm" disabled={enviando} onClick={() => void aprovar(pedido)}>
                                {pedido.situacao === "aberto" ? "Aprovar e gerar senha" : "Gerar outra senha"}
                              </Button>
                              {pedido.situacao === "aberto" && !pedido.senhaIncerta ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={enviando}
                                  onClick={() => void marcarSuspeito(pedido)}
                                >
                                  Marcar como suspeito
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </>
  );
}
