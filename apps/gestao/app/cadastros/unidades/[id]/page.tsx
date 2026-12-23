"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { atualizarUnidade, baixarFotoUnidade, obterUnidade } from "@todasaude/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { mostrarAviso } from "../../../aviso";
import { esquecerToken } from "../../profissionais/sessao";
import { urlDaApiPublica, useSessao } from "../../profissionais/acesso";

const CLASSE_CAMPO =
  "h-11 w-full rounded-lg border border-border bg-background px-3.5 text-sm text-foreground shadow-2xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

export default function EditarUnidade() {
  const parametros = useParams<{ id: string }>();
  const id = parametros.id;
  const { sessao } = useSessao();
  const [nome, setNome] = useState("");
  const [endereco, setEndereco] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [horarioDeFuncionamento, setHorarioDeFuncionamento] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [fotoChave, setFotoChave] = useState<string | null>(null);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [removerFoto, setRemoverFoto] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [pronta, setPronta] = useState(false);
  const seletorArquivo = useRef<HTMLInputElement>(null);

  const previaNovoArquivo = useMemo(() => (arquivo ? URL.createObjectURL(arquivo) : null), [arquivo]);

  useEffect(() => {
    return () => {
      if (previaNovoArquivo) URL.revokeObjectURL(previaNovoArquivo);
    };
  }, [previaNovoArquivo]);

  useEffect(() => {
    if (sessao.estado !== "token") return;
    let ativo = true;
    void obterUnidade(urlDaApiPublica(), sessao.token, id).then((resposta) => {
      if (!ativo) return;
      if (!resposta.ok) {
        if (resposta.status === 401) {
          esquecerToken();
          mostrarAviso("Sessão inválida.");
          return;
        }
        mostrarAviso(resposta.mensagem);
        return;
      }
      const u = resposta.corpo;
      setNome(u.nome);
      setEndereco(u.endereco);
      setTelefone(u.telefone);
      setEmail(u.email);
      setHorarioDeFuncionamento(u.horarioDeFuncionamento);
      setResponsavel(u.responsavel ?? "");
      setFotoChave(u.fotoChave);
      setPronta(true);
    });
    return () => {
      ativo = false;
    };
  }, [sessao, id]);

  useEffect(() => {
    if (sessao.estado !== "token" || !fotoChave || arquivo) {
      setFotoUrl((anterior) => {
        if (anterior) URL.revokeObjectURL(anterior);
        return null;
      });
      return;
    }
    let ativo = true;
    let criada: string | null = null;
    void baixarFotoUnidade(urlDaApiPublica(), sessao.token, id).then((resposta) => {
      if (!ativo || !resposta.ok) return;
      criada = URL.createObjectURL(resposta.corpo);
      setFotoUrl((anterior) => {
        if (anterior) URL.revokeObjectURL(anterior);
        return criada;
      });
    });
    return () => {
      ativo = false;
      if (criada) URL.revokeObjectURL(criada);
    };
  }, [sessao, id, fotoChave, arquivo]);

  async function salvar() {
    if (sessao.estado !== "token") return;
    setGravando(true);
    const formulario = new FormData();
    formulario.set("nome", nome);
    formulario.set("endereco", endereco);
    formulario.set("telefone", telefone);
    formulario.set("email", email);
    formulario.set("horarioDeFuncionamento", horarioDeFuncionamento);
    if (responsavel.trim()) formulario.set("responsavel", responsavel.trim());
    if (removerFoto && !arquivo) formulario.set("removerFoto", "true");
    if (arquivo) formulario.set("imagem", arquivo);
    const resposta = await atualizarUnidade(urlDaApiPublica(), sessao.token, id, formulario);
    setGravando(false);
    if (!resposta.ok) {
      if (resposta.status === 401) {
        esquecerToken();
        mostrarAviso("Sessão inválida.");
        return;
      }
      mostrarAviso(resposta.mensagem);
      return;
    }
    mostrarAviso("Unidade atualizada com sucesso.");
    setFotoChave(resposta.corpo.fotoChave);
    setRemoverFoto(false);
    setArquivo(null);
    if (seletorArquivo.current) seletorArquivo.current.value = "";
  }

  function excluirFoto() {
    setRemoverFoto(true);
    setFotoChave(null);
    setArquivo(null);
    if (seletorArquivo.current) seletorArquivo.current.value = "";
  }

  function limparNovoArquivo() {
    setArquivo(null);
    if (seletorArquivo.current) seletorArquivo.current.value = "";
  }

  if (sessao.estado === "falha") return <p className="text-destructive" role="alert">Sessão inválida.</p>;
  if (!pronta) return <p className="text-muted-foreground">Consultando a API…</p>;

  const imagemExibida = previaNovoArquivo ?? fotoUrl;

  return (
    <div className="min-h-0 flex-1 overflow-auto pb-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/cadastros/unidades"
            className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            ← Voltar para unidades
          </Link>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">{nome || "Editar unidade"}</h1>
        </div>
      </div>

      <Card className="max-w-4xl">
        <form
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault();
            void salvar();
          }}
        >
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="text-xl">Editar unidade de saúde</CardTitle>
            <CardDescription>
              Atualize os dados cadastrais, responsável ou foto da unidade. As alterações são auditadas ao salvar.
            </CardDescription>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-x-6 gap-y-5 pt-6 md:grid-cols-2">
            <Campo rotulo="Nome da unidade" obrigatorio cheio>
              <input
                className={CLASSE_CAMPO}
                maxLength={120}
                value={nome}
                onChange={(evento) => setNome(evento.target.value)}
              />
            </Campo>

            <Campo rotulo="Endereço completo" obrigatorio cheio>
              <input
                className={CLASSE_CAMPO}
                maxLength={200}
                value={endereco}
                onChange={(evento) => setEndereco(evento.target.value)}
              />
            </Campo>

            <Campo rotulo="Telefone" obrigatorio>
              <input
                className={CLASSE_CAMPO}
                maxLength={30}
                value={telefone}
                onChange={(evento) => setTelefone(evento.target.value)}
              />
            </Campo>

            <Campo rotulo="E-mail institucional" obrigatorio>
              <input
                className={CLASSE_CAMPO}
                type="email"
                maxLength={120}
                value={email}
                onChange={(evento) => setEmail(evento.target.value)}
              />
            </Campo>

            <Campo rotulo="Horário de funcionamento" obrigatorio>
              <input
                className={CLASSE_CAMPO}
                maxLength={120}
                value={horarioDeFuncionamento}
                onChange={(evento) => setHorarioDeFuncionamento(evento.target.value)}
              />
            </Campo>

            <Campo rotulo="Responsável" opcional>
              <input
                className={CLASSE_CAMPO}
                maxLength={120}
                placeholder="Ex.: Dra. Ana Paula Ribeiro"
                value={responsavel}
                onChange={(evento) => setResponsavel(evento.target.value)}
              />
            </Campo>

            <Campo rotulo="Foto da unidade" opcional cheio>
              <div className="flex flex-col gap-4 rounded-lg border border-dashed border-border bg-muted/20 p-4 sm:flex-row sm:items-center">
                {imagemExibida ? (
                  <img
                    src={imagemExibida}
                    alt={`Foto de ${nome}`}
                    className="h-24 w-36 shrink-0 rounded-md border border-border object-cover shadow-2xs"
                  />
                ) : (
                  <div className="flex h-24 w-36 shrink-0 items-center justify-center rounded-md border border-border bg-muted/50 text-xs font-medium text-muted-foreground">
                    Sem imagem
                  </div>
                )}

                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <input
                    ref={seletorArquivo}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="block w-full text-sm text-foreground file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground hover:file:bg-accent"
                    onChange={(evento) => {
                      const escolhido = evento.target.files?.[0] ?? null;
                      setArquivo(escolhido);
                      if (escolhido) setRemoverFoto(false);
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span>JPEG, PNG ou WebP, até 5 MB.</span>
                    {arquivo ? (
                      <button
                        type="button"
                        onClick={limparNovoArquivo}
                        className="font-medium text-foreground underline-offset-2 hover:underline"
                      >
                        Cancelar nova seleção ({arquivo.name})
                      </button>
                    ) : null}
                    {removerFoto && !arquivo ? (
                      <span className="font-medium text-destructive">
                        A foto atual será removida ao salvar.
                      </span>
                    ) : null}
                  </div>
                  {fotoChave && !arquivo ? (
                    <div className="pt-1">
                      <Button type="button" variant="destructive" size="sm" disabled={gravando} onClick={excluirFoto}>
                        Excluir foto
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            </Campo>
          </CardContent>

          <CardFooter className="flex flex-wrap items-center justify-end gap-3 border-t border-border/70 bg-muted/15 py-4">
            <Button asChild variant="outline" size="lg">
              <Link
                href="/cadastros/unidades"
                aria-disabled={gravando}
                tabIndex={gravando ? -1 : undefined}
                className={gravando ? "pointer-events-none opacity-50" : undefined}
              >
                Voltar
              </Link>
            </Button>
            <Button type="submit" size="lg" disabled={gravando}>
              {gravando ? "Salvando…" : "Salvar"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}

function Campo({
  rotulo,
  obrigatorio,
  opcional,
  cheio,
  children,
}: {
  rotulo: string;
  obrigatorio?: boolean;
  opcional?: boolean;
  cheio?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`flex flex-col gap-1.5 ${cheio ? "md:col-span-2" : ""}`}>
      <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        {rotulo}
        {obrigatorio ? <span className="text-destructive" aria-hidden="true">*</span> : null}
        {opcional ? <span className="text-xs font-normal text-muted-foreground">(opcional)</span> : null}
      </span>
      {children}
    </label>
  );
}
