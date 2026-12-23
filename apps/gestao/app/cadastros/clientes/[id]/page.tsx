"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { alterarCliente, baixarFotoCliente, obterCliente, type Cliente } from "@todasaude/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { mostrarAviso } from "../../../aviso";
import { garantirUsuarioDaSessao } from "../../profissionais/credencial";
import { esquecerToken, type UsuarioSessao } from "../../profissionais/sessao";
import { urlDaApiPublica, useSessao } from "../../profissionais/acesso";

const CLASSE_CAMPO =
  "h-11 w-full rounded-lg border border-border bg-background px-3.5 text-sm text-foreground shadow-2xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

type TipoCliente = Cliente["tipo"];

const ROTULO_TIPO: Record<TipoCliente, string> = {
  municipio: "Município",
  condominio: "Condomínio",
  empresa: "Empresa",
  associacao: "Associação",
};

export default function EditarCliente() {
  const parametros = useParams<{ id: string }>();
  const id = parametros.id;
  const { sessao } = useSessao();
  const [usuario, setUsuario] = useState<UsuarioSessao | null>(null);
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<TipoCliente>("municipio");
  const [endereco, setEndereco] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [fotoChave, setFotoChave] = useState<string | null>(null);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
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
    void garantirUsuarioDaSessao().then((lido) => {
      if (ativo) setUsuario(lido);
    });
    void obterCliente(urlDaApiPublica(), sessao.token, id).then((resposta) => {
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
      const cliente = resposta.corpo;
      setNome(cliente.nome);
      setTipo(cliente.tipo);
      setEndereco(cliente.endereco ?? "");
      setTelefone(cliente.telefone ?? "");
      setEmail(cliente.email ?? "");
      setFotoChave(cliente.fotoChave);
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
    void baixarFotoCliente(urlDaApiPublica(), sessao.token, id).then((resposta) => {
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
    formulario.set("tipo", tipo);
    formulario.set("endereco", endereco);
    formulario.set("telefone", telefone);
    formulario.set("email", email);
    if (arquivo) formulario.set("imagem", arquivo);
    const resposta = await alterarCliente(urlDaApiPublica(), sessao.token, id, formulario);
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
    mostrarAviso("Cliente atualizado com sucesso.");
    setFotoChave(resposta.corpo.fotoChave);
    setArquivo(null);
    if (seletorArquivo.current) seletorArquivo.current.value = "";
  }

  function limparNovoArquivo() {
    setArquivo(null);
    if (seletorArquivo.current) seletorArquivo.current.value = "";
  }

  if (sessao.estado === "falha") return <p className="text-destructive" role="alert">Sessão inválida.</p>;
  if (!pronta) return <p className="text-muted-foreground">Consultando a API…</p>;

  const somenteLeitura = usuario?.perfil === "gestor";
  const imagemExibida = previaNovoArquivo ?? fotoUrl;

  if (somenteLeitura) {
    return (
      <div className="min-h-0 flex-1 overflow-auto pb-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">{nome || "Cliente"}</h1>
          </div>
        </div>

        <Card className="max-w-4xl">
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="text-xl">Dados do cliente</CardTitle>
            <CardDescription>Consulta do cliente vinculado ao seu acesso.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-x-6 gap-y-5 pt-6 md:grid-cols-2">
            <div className="md:col-span-2">
              {fotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={fotoUrl}
                  alt="Foto do cliente"
                  className="h-24 w-36 rounded-md border border-border object-cover shadow-2xs"
                />
              ) : (
                <div className="flex h-24 w-36 items-center justify-center rounded-md border border-border bg-muted/50 text-xs font-medium text-muted-foreground">
                  Sem imagem
                </div>
              )}
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Nome</p>
              <p className="mt-1 text-sm font-medium text-foreground">{nome || "—"}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Tipo</p>
              <p className="mt-1 text-sm font-medium text-foreground">{ROTULO_TIPO[tipo] ?? tipo}</p>
            </div>
            <div className="md:col-span-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Endereço</p>
              <p className="mt-1 text-sm font-medium text-foreground">{endereco || "—"}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Telefone</p>
              <p className="mt-1 text-sm font-medium text-foreground">{telefone || "—"}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">E-mail</p>
              <p className="mt-1 text-sm font-medium text-foreground">{email || "—"}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto pb-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/cadastros/clientes"
            className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            ← Voltar para clientes
          </Link>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">{nome || "Editar cliente"}</h1>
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
            <CardTitle className="text-xl">Editar cliente</CardTitle>
            <CardDescription>
              Atualize os dados ou troque a foto. Depois de gravados, endereço, telefone, e-mail e foto não voltam a
              vazio.
            </CardDescription>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-x-6 gap-y-5 pt-6 md:grid-cols-2">
            <Campo rotulo="Nome" obrigatorio cheio>
              <input
                className={CLASSE_CAMPO}
                maxLength={120}
                value={nome}
                onChange={(evento) => setNome(evento.target.value)}
              />
            </Campo>

            <Campo rotulo="Tipo" obrigatorio>
              <select
                className={CLASSE_CAMPO}
                value={tipo}
                onChange={(evento) => setTipo(evento.target.value as TipoCliente)}
              >
                <option value="municipio">Município</option>
                <option value="condominio">Condomínio</option>
                <option value="empresa">Empresa</option>
                <option value="associacao">Associação</option>
              </select>
            </Campo>

            <Campo rotulo="Endereço" obrigatorio cheio>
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

            <Campo rotulo="E-mail" obrigatorio>
              <input
                className={CLASSE_CAMPO}
                type="email"
                maxLength={120}
                value={email}
                onChange={(evento) => setEmail(evento.target.value)}
              />
            </Campo>

            <Campo rotulo="Foto" cheio>
              <div className="flex flex-col gap-3 rounded-lg border border-dashed border-border bg-muted/20 p-4 sm:flex-row sm:items-center">
                {imagemExibida ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imagemExibida}
                    alt="Foto do cliente"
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
                    onChange={(evento) => setArquivo(evento.target.files?.[0] ?? null)}
                  />
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span>JPEG, PNG ou WebP, até 5 MB. Trocar a foto mantém a anterior até salvar.</span>
                    {arquivo ? (
                      <button
                        type="button"
                        onClick={limparNovoArquivo}
                        className="font-medium text-destructive underline-offset-2 hover:underline"
                      >
                        Remover seleção ({arquivo.name})
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </Campo>
          </CardContent>

          <CardFooter className="flex flex-wrap items-center justify-end gap-3 border-t border-border/70 bg-muted/15 py-4">
            <Button asChild variant="outline" size="lg">
              <Link
                href="/cadastros/clientes"
                aria-disabled={gravando}
                tabIndex={gravando ? -1 : undefined}
                className={gravando ? "pointer-events-none opacity-50" : undefined}
              >
                Cancelar
              </Link>
            </Button>
            <Button type="submit" size="lg" disabled={gravando}>
              {gravando ? "Salvando…" : "Salvar alterações"}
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
  cheio,
  children,
}: {
  rotulo: string;
  obrigatorio?: boolean;
  cheio?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`flex flex-col gap-1.5 ${cheio ? "md:col-span-2" : ""}`}>
      <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        {rotulo}
        {obrigatorio ? <span className="text-destructive" aria-hidden="true">*</span> : null}
      </span>
      {children}
    </label>
  );
}
