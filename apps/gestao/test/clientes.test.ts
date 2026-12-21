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
