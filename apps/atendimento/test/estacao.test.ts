// @ts-nocheck — o runner exige o sufixo .ts; o tsconfig deste app não liga allowImportingTsExtensions.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AUTORIA,
  CAMPOS_CONDUTA,
  OFICIOS,
  PACIENTES_DEMO,
  aplicarConduta,
  filtrarFila,
} from "../app/estacao/demo.ts";

const carlos = PACIENTES_DEMO.find(({ id }) => id === "carlos");

function achados(termo) {
  return filtrarFila(PACIENTES_DEMO, termo).map(({ id }) => id);
}

/** Aplica em Carlos, exige sucesso e confere que a entrada não mudou. */
function aplicar(conduta, { oficio = "medico", autor = "Ana Souza", papel = "Medicina" } = {}) {
  const antes = structuredClone(carlos);
  const resultado = aplicarConduta(
    carlos,
    { campo1: "", campo2: "", orientacao: "Retorno em 30 dias.", ...conduta },
    oficio,
    autor,
    papel,
  );
  assert.deepEqual(carlos, antes, "aplicarConduta não pode mutar o paciente recebido");
  assert.equal(resultado.tipo, "ok", resultado.mensagem);
  return resultado;
}

function conferirNota(paciente, text) {
  assert.deepEqual(paciente.notes, [
    { role: "Medicina", author: "Ana Souza (Medicina)", date: "Agora", text },
    ...carlos.notes,
  ]);
}

test("a fila tem os quatro pacientes do protótipo, na ordem", () => {
  assert.deepEqual(
    PACIENTES_DEMO.map(({ id, name }) => [id, name]),
    [
      ["lucas", "Lucas Mendes Silva"],
      ["mariana", "Mariana Costa Oliveira"],
      ["carlos", "Carlos Eduardo Pereira"],
      ["helena", "Helena Rodrigues dos Santos"],
    ],
  );
});

test("a busca acha por nome, CNS e bairro, sem depender de acento", () => {
  assert.deepEqual(achados("helena"), ["helena"]);
  assert.deepEqual(achados("Helena"), ["helena"]);
  assert.deepEqual(achados("708.1104"), ["carlos"]);
  assert.deepEqual(achados("7081104"), ["carlos"]);
  assert.deepEqual(achados("jardim"), ["carlos"]);
  assert.deepEqual(achados("Esperanca"), ["carlos"]);
  assert.deepEqual(achados("zzz"), []);
});

test("busca vazia mostra a fila inteira", () => {
  assert.equal(achados("").length, 4);
  assert.equal(achados("   ").length, 4);
});

test("cada ofício vê alertas diferentes no mesmo paciente", () => {
  for (const { id, copilot } of PACIENTES_DEMO) {
    const alertas = OFICIOS.map(([oficio]) => copilot[oficio]);
    assert.ok(alertas.every((lista) => lista.length > 0), id);
    assert.equal(new Set(alertas.map((lista) => JSON.stringify(lista))).size, 3, id);
  }
});

test("os campos de escolha têm primeiro valor definido", () => {
  assert.equal(CAMPOS_CONDUTA.recomendacao[0].opcoes[0][0], "Exame");
  assert.equal(CAMPOS_CONDUTA.programa[0].opcoes[0][0], "sadio");
});

test("prescrição entra no topo das prescrições e da linha do tempo", () => {
  const { paciente, aviso } = aplicar({
    tipo: "prescricao",
    campo1: "Anlodipino 5 mg",
    campo2: "1 comprimido à noite",
  });
  assert.deepEqual(paciente.prescricoes, [
    { id: "rx3", name: "Anlodipino 5 mg", dosage: "1 comprimido à noite", until: "90 dias" },
    ...carlos.prescricoes,
  ]);
  assert.deepEqual(paciente.recomendacoes, carlos.recomendacoes);
  conferirNota(paciente, "Prescrição: Anlodipino 5 mg (1 comprimido à noite). Retorno em 30 dias.");
  assert.equal(
    aviso,
    "Prescrição registrada na demonstração. No produto, ela vai para o app de Carlos.",
  );
});

test("exame ou vacina entra como pendência no topo", () => {
  const { paciente, aviso } = aplicar({
    tipo: "recomendacao",
    campo1: "Exame",
    campo2: "Microalbuminúria",
  });
  assert.deepEqual(paciente.recomendacoes, [
    {
      id: "rc4",
      cat: "Exame",
      title: "Microalbuminúria",
      due: "Solicitado pela equipe",
      status: "Pendente",
    },
    ...carlos.recomendacoes,
  ]);
  assert.deepEqual(paciente.prescricoes, carlos.prescricoes);
  conferirNota(paciente, "Exame: Microalbuminúria. Retorno em 30 dias.");
  assert.equal(
    aviso,
    "Pendência registrada na demonstração. No produto, ela entra na carteira do paciente.",
  );
});

test("reclassificar troca status, linha de cuidado e texto da classificação", () => {
  const casos = [
    ["sadio", "Equipe reclassificou para promoção: Vida ativa"],
    ["monitorado", "Equipe direcionou para prevenção: Vida ativa"],
  ];
  for (const [status, ai] of casos) {
    const { paciente, aviso } = aplicar({
      tipo: "programa",
      campo1: status,
      campo2: "Vida ativa",
    });
    assert.equal(paciente.status, status);
    assert.equal(paciente.program, "Vida ativa");
    assert.equal(paciente.ai, ai);
    conferirNota(paciente, "Programa alterado para Vida ativa. Retorno em 30 dias.");
    assert.equal(
      aviso,
      "Reclassificação registrada na demonstração. No produto, o cartão e os totais do município mudam.",
    );
  }
});

test("evolução só entra na linha do tempo", () => {
  const { paciente, aviso } = aplicar({ tipo: "evolucao", campo1: "Consulta de seguimento" });
  conferirNota(paciente, "Consulta de seguimento: Retorno em 30 dias.");
  assert.deepEqual({ ...paciente, notes: carlos.notes }, carlos);
  assert.equal(aviso, "Evolução registrada na linha do tempo da demonstração.");
});

test("a autoria leva o papel real da conta e cai no genérico do ofício sem nome", () => {
  const evolucao = { tipo: "evolucao", campo1: "Visita" };
  const nota = (opcoes) =>
    aplicar(evolucao, { oficio: "assistente_social", ...opcoes }).paciente.notes[0];

  assert.equal(nota({ autor: "Ana Souza", papel: "Apoio" }).author, "Ana Souza (Apoio)");
  assert.equal(nota({ autor: "Ana Souza", papel: "Apoio" }).role, "Serviço Social");
  assert.equal(nota({ autor: "Ana Souza", papel: "" }).author, "Ana Souza");
  for (const [oficio] of OFICIOS) {
    assert.equal(nota({ oficio, autor: "", papel: "Apoio" }).author, AUTORIA[oficio][1]);
  }
});

test("conduta incompleta é recusada com a frase do que falta", () => {
  const recusas = [
    [{ tipo: "evolucao", campo1: "Visita", orientacao: "   " }, "Descreva a conduta."],
    [{ tipo: "evolucao", campo1: "" }, "Preencha os campos da conduta."],
    [{ tipo: "prescricao", campo1: "Losartana 50 mg" }, "Preencha os campos da conduta."],
    [{ tipo: "recomendacao", campo1: "Exame" }, "Preencha os campos da conduta."],
    [{ tipo: "programa", campo1: "sadio" }, "Preencha os campos da conduta."],
    [
      { tipo: "programa", campo1: "outro", campo2: "Hiperdia" },
      "Preencha os campos da conduta.",
    ],
  ];
  const antes = structuredClone(carlos);
  for (const [conduta, mensagem] of recusas) {
    const completa = { campo1: "", campo2: "", orientacao: "Retorno.", ...conduta };
    assert.deepEqual(aplicarConduta(carlos, completa, "medico", "Ana Souza", "Medicina"), {
      tipo: "erro",
      mensagem,
    });
  }
  assert.deepEqual(carlos, antes);
});
