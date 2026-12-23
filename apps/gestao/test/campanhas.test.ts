// @ts-nocheck
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const novo = readFileSync("apps/gestao/app/cadastros/campanhas/novo/page.tsx", "utf8");
const lista = readFileSync("apps/gestao/app/cadastros/campanhas/page.tsx", "utf8");
const componente = readFileSync("apps/gestao/components/lista-campanhas.tsx", "utf8");
const auxiliares = readFileSync("apps/gestao/lib/campanhas.ts", "utf8");
const clienteCampanhas = readFileSync("packages/api-client/src/campanhas.ts", "utf8");
const indiceCliente = readFileSync("packages/api-client/src/index.ts", "utf8");
const dialogo = readFileSync("apps/gestao/components/ui/dialog.tsx", "utf8");
const pacoteGestao = readFileSync("apps/gestao/package.json", "utf8");
const campanhaWeb = readFileSync("apps/gestao/components/campanha-web.tsx", "utf8");
const hookImagens = readFileSync("apps/gestao/components/use-imagens-campanha.ts", "utf8");
const aviso = readFileSync("apps/gestao/app/aviso.tsx", "utf8");
const layout = readFileSync("apps/gestao/app/layout.tsx", "utf8");
const sessao = readFileSync("apps/gestao/app/cadastros/profissionais/sessao.ts", "utf8");

test("critério 1: sucesso mostra o toast e navega para a lista sem window.location.assign", () => {
  assert.ok(novo.includes('mostrarAviso("Campanha salva com sucesso.")'));
  assert.ok(novo.includes('router.push("/cadastros/campanhas")'));
  assert.equal(novo.includes("window.location.assign"), false);
  assert.ok(aviso.includes("left: 16"));
  assert.ok(aviso.includes("bottom: 16"));
  assert.ok(aviso.includes("5000"));
  assert.ok(layout.includes("<Aviso />"));
  assert.equal(lista.includes("SEM_PERMISSAO"), false);
  assert.equal(novo.includes("SEM_PERMISSAO"), false);
});

test("critério 3: o botão fica inativo antes do await e volta em caso de falha", () => {
  assert.ok(novo.includes("Salvar campanha"));
  assert.ok(novo.includes("disabled={gravando}"));
  const liga = novo.indexOf("setGravando(true)");
  const espera = novo.indexOf("await criarCampanha");
  assert.notEqual(liga, -1);
  assert.notEqual(espera, -1);
  assert.ok(liga < espera);
  assert.ok(novo.includes("setGravando(false)"));
});

test("a página usa o componente ListaCampanhas e o botão Nova campanha", () => {
  assert.ok(lista.includes('import { ListaCampanhas } from "@/components/lista-campanhas"'));
  assert.ok(lista.includes("<ListaCampanhas"));
  assert.ok(lista.includes("campanhas={campanhas}"));
  assert.ok(lista.includes("base={urlDaApiPublica()}"));
  assert.ok(lista.includes("token={sessao.token}"));
  assert.ok(lista.includes("mostrarCliente={ehAdmin}"));
  assert.ok(lista.includes("Nova campanha"));
  assert.equal(lista.includes("<table"), false);
  assert.equal(lista.includes('className="panel"'), false);
  assert.equal(lista.includes('className="btn'), false);
});

test("o componente mostra as colunas, o estado vazio e formata a data em DD/MM/AAAA", () => {
  assert.ok(componente.includes("Nenhuma campanha cadastrada."));
  assert.ok(componente.includes("Folder"));
  assert.ok(componente.includes("Exibir na web"));
  assert.ok(componente.includes("dataBr(campanha.inicio)"));
  assert.ok(auxiliares.includes('split("-").reverse().join("/")'));
  assert.equal(componente.includes("YYYY-MM-DD"), false);
});

test("critério 2: a lista filtra por período com os campos De e Até e avisa o intervalo invertido", () => {
  assert.equal((componente.match(/type="date"/g) ?? []).length, 2);
  assert.ok(/>\s*De\s*</.test(componente));
  assert.ok(/>\s*Até\s*</.test(componente));
  assert.ok(componente.includes("A data final não pode ser anterior à inicial."));
  assert.ok(componente.includes("filtrarPorPeriodo("));
  assert.ok(componente.includes("aria-invalid"));
});

test("o filtro tem os botões Buscar e Limpar e só age ao enviar o formulário", () => {
  assert.ok(componente.includes("<form"));
  assert.ok(componente.includes("onSubmit={buscar}"));
  assert.ok(componente.includes('type="submit"'));
  assert.ok(/Buscar\s*<\/Button>/.test(componente));
  assert.ok(/Limpar\s*<\/Button>/.test(componente));
  assert.ok(componente.includes("onClick={limpar}"));
  // os campos escrevem no rascunho; a lista só lê o filtro aplicado
  assert.ok(componente.includes("setFiltro(rascunho)"));
  assert.ok(componente.includes("setRascunho(SEM_FILTRO)"));
  assert.ok(componente.includes("setFiltro(SEM_FILTRO)"));
  assert.equal(componente.includes("setTermo("), false);
});

test("a lista mostra 15 campanhas por página por padrão", () => {
  assert.ok(componente.includes("tamanhoPagina = 15"));
  assert.equal(componente.includes("tamanhoPagina = 20"), false);
});

test("critério 3: a coluna Folder mostra a miniatura carregada pelo hook, ou Sem folder", () => {
  assert.ok(componente.includes("useImagensCampanha(base, token, fatia)"));
  assert.ok(componente.includes("alt={`Folder da campanha ${campanha.titulo}`}"));
  assert.ok(componente.includes("Sem folder"));
  assert.ok(componente.includes('["folder", "titulo", "periodo", "situacao", "web"]'));
});

test("critério 5: clicar na linha abre o modal com a campanha como na web", () => {
  assert.ok(componente.includes('from "@/components/ui/dialog"'));
  assert.ok(componente.includes("CampanhaWeb"));
  assert.ok(componente.includes("Esta campanha não aparece na web."));
  assert.ok(componente.includes("data-abrir"));
  assert.ok(componente.includes('querySelector<HTMLButtonElement>("button[data-abrir]")'));
  assert.ok(componente.includes("previa = true"));
});

test("critério 5: ao fechar o modal a lista devolve o foco ao botão do título (o Radix só devolve ao DialogTrigger)", () => {
  assert.ok(componente.includes("retornoFoco"));
  assert.ok(componente.includes("onCloseAutoFocus"));
  assert.ok(componente.includes("evento.preventDefault()"));
  assert.ok(componente.includes("retornoFoco.current?.focus()"));
  // as duas portas de entrada guardam o botão: o clique no botão e o clique na linha
  assert.equal((componente.match(/retornoFoco\.current = /g) ?? []).length, 2);
});

test("critério 4: o cliente exporta baixarImagemCampanha e pede /campanhas/:id/imagem com o token", () => {
  assert.ok(indiceCliente.includes("baixarImagemCampanha"));
  assert.ok(clienteCampanhas.includes("export async function baixarImagemCampanha"));
  assert.ok(clienteCampanhas.includes("`/campanhas/${encodeURIComponent(id)}/imagem`"));
  assert.ok(clienteCampanhas.includes("authorization: `Bearer ${token}`"));
  assert.ok(clienteCampanhas.includes("await resposta.blob()"));
});

test("critério 5: ui/dialog.tsx é o Dialog do Radix e o app declara a dependência", () => {
  assert.ok(dialogo.includes('from "@radix-ui/react-dialog"'));
  assert.ok(dialogo.includes("export function DialogContent"));
  assert.ok(dialogo.includes("Fechar"));
  assert.ok(pacoteGestao.includes('"@radix-ui/react-dialog"'));
});

test("critério 5: CampanhaWeb mostra o folder em 16:9 e a descrição com quebras de linha", () => {
  assert.ok(campanhaWeb.includes("whitespace-pre-line"));
  assert.ok(campanhaWeb.includes("aspect-video"));
  assert.ok(campanhaWeb.includes("Sem folder"));
  assert.ok(campanhaWeb.includes("alt={`Folder da campanha ${campanha.titulo}`}"));
  assert.equal(campanhaWeb.includes("useState"), false);
});

test("critério 3: o hook baixa só campanhas com imagem e revoga os endereços temporários", () => {
  assert.ok(hookImagens.startsWith('"use client"'));
  assert.ok(hookImagens.includes("baixarImagemCampanha(base, token, id)"));
  assert.ok(hookImagens.includes(".filter((c) => c.temImagem)"));
  assert.ok(hookImagens.includes("URL.createObjectURL"));
  assert.ok((hookImagens.match(/URL\.revokeObjectURL/g) ?? []).length >= 2);
});

test("formulário traz os campos, a legenda do folder e sem required", () => {
  for (const texto of [
    "Título",
    "Subtítulo",
    "Início",
    "Fim",
    "Descrição",
    "Exibir na web",
    "Imagem do folder",
    "até 5 MB",
    "JPEG, PNG ou WebP, até 5 MB",
    "accept=\"image/jpeg,image/png,image/webp\"",
  ]) {
    assert.ok(novo.includes(texto), texto);
  }
  assert.equal(/\brequired\b/.test(novo), false);
  assert.ok(novo.includes("maxLength={120}"));
  assert.ok(novo.includes("maxLength={160}"));
  assert.ok(novo.includes("maxLength={4000}"));
  assert.ok(novo.includes("mostrarAviso(resposta.mensagem)"));
});

test("critério 4: a sessão redireciona para /entrar sem redirect externo", () => {
  assert.equal(sessao.includes("ENTRADAS"), false);
  assert.equal(sessao.includes("const REDIRECT"), false);
  assert.equal(sessao.includes("redirect_uri"), false);
  assert.ok(sessao.includes('window.location.assign("/entrar")'));
});
