import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  clienteEscolhidoInicial,
  corpoComCliente,
  unidadesDoCliente,
} from "../lib/cliente-cadastro.ts";

const pacienteNovo = readFileSync("apps/gestao/app/cadastros/pacientes/novo/page.tsx", "utf8");
const pacienteEdicao = readFileSync("apps/gestao/app/cadastros/pacientes/[id]/page.tsx", "utf8");
const pacienteForm = readFileSync("apps/gestao/app/cadastros/pacientes/formulario.tsx", "utf8");
const profissionalNovo = readFileSync("apps/gestao/app/cadastros/profissionais/novo/page.tsx", "utf8");
const profissionalEdicao = readFileSync("apps/gestao/app/cadastros/profissionais/[id]/page.tsx", "utf8");
const profissionalForm = readFileSync("apps/gestao/app/cadastros/profissionais/formulario.tsx", "utf8");
const unidadeNovo = readFileSync("apps/gestao/app/cadastros/unidades/novo/page.tsx", "utf8");
const unidadeEdicao = readFileSync("apps/gestao/app/cadastros/unidades/[id]/page.tsx", "utf8");
const campanhaNovo = readFileSync("apps/gestao/app/cadastros/campanhas/novo/page.tsx", "utf8");

test("com um cliente, o select do admin já vem escolhido", () => {
  assert.equal(clienteEscolhidoInicial([{ id: "95c1e000-0000-4000-8000-000000000095" }]), "95c1e000-0000-4000-8000-000000000095");
});

test("com dois clientes, o select começa vazio", () => {
  assert.equal(
    clienteEscolhidoInicial([
      { id: "95c1e000-0000-4000-8000-000000000095" },
      { id: "95c1e000-0000-4000-8000-000000000096" },
    ]),
    "",
  );
});

test("sem cliente escolhido, o select de unidade fica vazio", () => {
  const unidades = [
    { id: "u1", clienteId: "c1" },
    { id: "u2", clienteId: "c2" },
  ];
  assert.deepEqual(unidadesDoCliente(unidades, ""), []);
  assert.deepEqual(unidadesDoCliente(unidades, "c1"), [{ id: "u1", clienteId: "c1" }]);
});

test("a criação leva clienteId e a alteração não", () => {
  assert.deepEqual(corpoComCliente({ nome: "Ana" }, "c1"), { nome: "Ana", clienteId: "c1" });
  assert.deepEqual(corpoComCliente({ nome: "Ana" }, ""), { nome: "Ana" });
});

test("os cadastros novos do admin listam clientes e enviam clienteId", () => {
  for (const fonte of [pacienteNovo, profissionalNovo, unidadeNovo, campanhaNovo]) {
    assert.ok(fonte.includes("listarClientes"));
    assert.ok(fonte.includes("clienteEscolhidoInicial"));
    assert.ok(fonte.includes("clienteId"));
  }
  assert.ok(pacienteNovo.includes("corpoComCliente"));
  assert.ok(profissionalNovo.includes("corpoComCliente"));
  assert.ok(unidadeNovo.includes("criarUnidade"));
  assert.ok(unidadeNovo.includes("clienteId"));
  assert.ok(campanhaNovo.includes("criarCampanha"));
  assert.ok(campanhaNovo.includes("clienteId"));
  assert.ok(pacienteForm.includes("Cliente"));
  assert.ok(profissionalForm.includes("Cliente"));
  assert.ok(unidadeNovo.includes("Cliente"));
  assert.ok(campanhaNovo.includes("Cliente"));
});

test("trocar o cliente no paciente novo limpa a unidade", () => {
  assert.ok(pacienteNovo.includes("unidadesDoCliente"));
  assert.ok(pacienteNovo.includes('unidadeId: ""') || pacienteNovo.includes("unidadeId: \"\""));
});

test("a edição não envia clienteId e o paciente filtra a unidade pelo cliente da ficha", () => {
  assert.equal(pacienteEdicao.includes("corpoComCliente"), false);
  assert.equal(profissionalEdicao.includes("corpoComCliente"), false);
  assert.equal(unidadeEdicao.includes("clienteId"), false);
  assert.ok(pacienteEdicao.includes("unidadesDoCliente"));
  assert.ok(pacienteEdicao.includes("clienteId"));
  assert.ok(pacienteEdicao.includes("atualizarPaciente"));
  assert.ok(profissionalEdicao.includes("atualizarProfissional"));
});

const menu = readFileSync("apps/gestao/app/cadastros/pacientes/shell-administracao.tsx", "utf8");
const clientesLista = readFileSync("apps/gestao/app/cadastros/clientes/page.tsx", "utf8");
const clientesNovo = readFileSync("apps/gestao/app/cadastros/clientes/novo/page.tsx", "utf8");
const clientesFicha = readFileSync("apps/gestao/app/cadastros/clientes/[id]/page.tsx", "utf8");

test("o menu do admin tem Clientes com Lista e Novo", () => {
  assert.ok(menu.includes('label: "Clientes"'));
  assert.ok(menu.includes('lista: "/cadastros/clientes"'));
  assert.ok(menu.includes('novo: "/cadastros/clientes/novo"'));
  assert.ok(menu.includes("Lista"));
  assert.ok(menu.includes("Novo"));
});

test("as telas de cliente listam, criam e editam com foto autenticada", () => {
  assert.ok(clientesLista.includes("listarClientes"));
  assert.ok(clientesLista.includes("baixarFotoCliente"));
  assert.ok(clientesLista.includes("/cadastros/clientes/novo"));
  assert.ok(clientesNovo.includes("criarCliente"));
  assert.ok(clientesNovo.includes('formulario.set("imagem"'));
  assert.ok(clientesFicha.includes("obterCliente"));
  assert.ok(clientesFicha.includes("alterarCliente"));
  assert.ok(clientesFicha.includes("baixarFotoCliente"));
  assert.ok(clientesFicha.includes('formulario.set("imagem"'));
});

const pacientesLista = readFileSync("apps/gestao/app/cadastros/pacientes/page.tsx", "utf8");
const profissionaisLista = readFileSync("apps/gestao/app/cadastros/profissionais/page.tsx", "utf8");
const unidadesLista = readFileSync("apps/gestao/app/cadastros/unidades/page.tsx", "utf8");
const campanhasLista = readFileSync("apps/gestao/app/cadastros/campanhas/page.tsx", "utf8");
const componenteCampanhas = readFileSync("apps/gestao/components/lista-campanhas.tsx", "utf8");
const credencial = readFileSync("apps/gestao/app/cadastros/profissionais/credencial.ts", "utf8");
const sessao = readFileSync("apps/gestao/app/cadastros/profissionais/sessao.ts", "utf8");
const entrarForm = readFileSync("apps/gestao/app/(publico)/entrar/formulario.tsx", "utf8");
const textosPublico = readFileSync("apps/gestao/app/(publico)/textos.ts", "utf8");

test("a tela da senha temporária do profissional mostra /entrar/esqueci e mantém o atendimento", () => {
  assert.ok(profissionalNovo.includes("http://localhost:3012/entrar"));
  assert.ok(profissionalNovo.includes("/entrar/esqueci"));
  assert.ok(profissionalNovo.includes("Para definir a senha, abra /entrar/esqueci na gestão."));
});

test("o menu do gestor aponta para o próprio cliente sem Novo", () => {
  assert.ok(menu.includes("garantirUsuarioDaSessao"));
  assert.ok(menu.includes('usuario?.perfil === "gestor"'));
  assert.ok(menu.includes("/cadastros/clientes/${usuario.clienteId}"));
  const ramoGestor = menu.slice(menu.indexOf('if (grupo.id === "cli" && ehGestor)'), menu.indexOf("const expandido = aberto === grupo.id;"));
  assert.ok(ramoGestor.includes("href={hrefClienteGestor}"));
  assert.equal(ramoGestor.includes("Novo"), false);
});

test("a ficha do cliente é só-leitura para gestor, sem salvar nem troca de foto", () => {
  assert.ok(clientesFicha.includes("garantirUsuarioDaSessao"));
  assert.ok(clientesFicha.includes('const somenteLeitura = usuario?.perfil === "gestor"'));
  const inicioLeitura = clientesFicha.indexOf("if (somenteLeitura)");
  const inicioForm = clientesFicha.indexOf("<form");
  assert.notEqual(inicioLeitura, -1);
  assert.notEqual(inicioForm, -1);
  assert.ok(inicioLeitura < inicioForm);
  const blocoLeitura = clientesFicha.slice(inicioLeitura, inicioForm);
  assert.equal(blocoLeitura.includes("Salvar alterações"), false);
  assert.equal(blocoLeitura.includes('type="file"'), false);
});

test("select de cliente aparece só para admin nos quatro formulários e gestor vê suas unidades no paciente novo", () => {
  for (const fonte of [pacienteNovo, profissionalNovo, unidadeNovo, campanhaNovo]) {
    assert.ok(fonte.includes("garantirUsuarioDaSessao"));
    assert.ok(fonte.includes('usuario?.perfil === "admin"'));
    assert.ok(fonte.includes("if (!admin) return;"));
  }
  assert.ok(pacienteNovo.includes("ehAdmin ? unidadesDoCliente(unidades, clienteId) : unidades"));
  assert.ok(pacienteNovo.includes("clientes={ehAdmin ? clientes : undefined}"));
  assert.ok(profissionalNovo.includes("clientes={ehAdmin ? clientes : undefined}"));
  assert.ok(unidadeNovo.includes("{ehAdmin ? ("));
  assert.ok(campanhaNovo.includes("{ehAdmin ? ("));
});

test("lista e ficha de unidade carregam foto autenticada e revogam blob", () => {
  for (const fonte of [unidadesLista, unidadeEdicao]) {
    assert.ok(fonte.includes("baixarFotoUnidade"));
    assert.ok(fonte.includes("URL.createObjectURL"));
    assert.ok(fonte.includes("URL.revokeObjectURL"));
    assert.equal(fonte.includes("/foto"), false);
  }
});

test("listas de paciente, profissional, unidade e campanha mostram coluna Cliente para admin", () => {
  for (const fonte of [pacientesLista, profissionaisLista, unidadesLista, campanhasLista]) {
    assert.ok(fonte.includes("garantirUsuarioDaSessao"));
    assert.ok(fonte.includes('usuario?.perfil === "admin"'));
  }
  assert.ok(pacientesLista.includes("paciente.clienteNome"));
  assert.ok(profissionaisLista.includes("ficha.clienteNome"));
  assert.ok(unidadesLista.includes("unidade.clienteNome"));
  assert.ok(campanhasLista.includes("mostrarCliente={ehAdmin}"));
  assert.ok(componenteCampanhas.includes('cliente: "Cliente"'));
  assert.ok(componenteCampanhas.includes("campanha.clienteNome"));
});

test("login aceita gestao_unidade, chama /eu antes de validar, trata UPDATE_PASSWORD e remove link Esqueci a senha", () => {
  assert.ok(credencial.includes('json.papel !== "gestao" && json.papel !== "gestao_unidade"'));
  const idxEu = credencial.indexOf("/eu");
  const idxValidar = credencial.indexOf("/v1/auth/validar");
  assert.notEqual(idxEu, -1);
  assert.notEqual(idxValidar, -1);
  assert.ok(idxEu < idxValidar);
  assert.ok(credencial.includes("esquecerToken()"));
  assert.ok(credencial.includes('acoesRequeridas.includes("UPDATE_PASSWORD") ? "primeira-senha" : "ok"'));
  assert.ok(sessao.includes("perfil?: PerfilSessao"));
  assert.ok(sessao.includes("clienteId?: string | null"));
  assert.ok(sessao.includes("clienteNome?: string | null"));
  assert.ok(entrarForm.includes('if (resultado === "primeira-senha")'));
  assert.ok(entrarForm.includes('window.location.assign("/entrar/primeira-senha")'));
  assert.ok(entrarForm.includes("window.location.assign(entrar.destino)"));
  assert.equal(entrarForm.includes("/entrar/esqueci"), false);
  assert.equal(entrarForm.includes("urlEsqueciSenha"), false);
  assert.ok(textosPublico.includes("Esqueceu a senha? Peça a redefinição a quem opera o sistema."));
});
