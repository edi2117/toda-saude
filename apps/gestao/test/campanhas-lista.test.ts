import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dataBr,
  filtrarCampanhas,
  filtrarPorPeriodo,
  hojeIso,
  intervaloValido,
  ordenarCampanhas,
  situacaoDaCampanha,
} from "../lib/campanhas.ts";

const hoje = "2026-12-16";

test("a situação sai do dia de hoje contra início e fim, com o fim incluso", () => {
  assert.equal(situacaoDaCampanha({ inicio: "2026-12-17", fim: "2027-01-10" }, hoje), "agendada");
  assert.equal(situacaoDaCampanha({ inicio: "2026-12-16", fim: "2026-12-31" }, hoje), "em_andamento");
  assert.equal(situacaoDaCampanha({ inicio: "2026-12-01", fim: "2026-12-16" }, hoje), "em_andamento");
  assert.equal(situacaoDaCampanha({ inicio: "2026-11-01", fim: "2026-12-15" }, hoje), "encerrada");
});

test("ordena em andamento, agendadas e encerradas, e as encerradas da mais recente para a mais antiga", () => {
  const campanhas = [
    { titulo: "B encerrada antiga", inicio: "2026-01-01", fim: "2026-02-01" },
    { titulo: "C agendada", inicio: "2027-02-01", fim: "2027-03-01" },
    { titulo: "A andamento", inicio: "2026-12-01", fim: "2026-12-30" },
    { titulo: "D encerrada recente", inicio: "2026-10-01", fim: "2026-11-01" },
    { titulo: "E agendada cedo", inicio: "2027-01-05", fim: "2027-01-20" },
  ];
  const ordem = ordenarCampanhas(campanhas, hoje).map((campanha) => campanha.titulo);
  assert.deepEqual(ordem, [
    "A andamento",
    "E agendada cedo",
    "C agendada",
    "D encerrada recente",
    "B encerrada antiga",
  ]);
  assert.equal(campanhas[0]?.titulo, "B encerrada antiga");
});

test("a busca ignora acento e caixa e olha título e subtítulo", () => {
  const campanhas = [
    { titulo: "Vacinação contra a gripe", subtitulo: "Idosos e crianças" },
    { titulo: "Outubro Rosa", subtitulo: "Mamografia gratuita" },
  ];
  assert.deepEqual(filtrarCampanhas(campanhas, "VACINACAO").map((c) => c.titulo), ["Vacinação contra a gripe"]);
  assert.deepEqual(filtrarCampanhas(campanhas, "criancas").map((c) => c.titulo), ["Vacinação contra a gripe"]);
  assert.deepEqual(filtrarCampanhas(campanhas, "mamografia").map((c) => c.titulo), ["Outubro Rosa"]);
  assert.equal(filtrarCampanhas(campanhas, "  ").length, 2);
  assert.equal(filtrarCampanhas(campanhas, "dengue").length, 0);
});

test("formata a data em DD/MM/AAAA e o dia local em AAAA-MM-DD", () => {
  assert.equal(dataBr("2026-12-05"), "05/12/2026");
  assert.equal(hojeIso(new Date(2026, 0, 9)), "2026-01-09");
});

const periodos = [
  { id: "a", inicio: "2026-12-01", fim: "2026-12-10" },
  { id: "b", inicio: "2026-12-10", fim: "2026-12-20" },
  { id: "c", inicio: "2026-12-21", fim: "2026-12-31" },
  { id: "d", inicio: "2026-11-01", fim: "2027-02-01" },
];

function ids(campanhas: { id: string }[]) {
  return campanhas.map((campanha) => campanha.id);
}

test("o período filtra por sobreposição, com os extremos inclusos", () => {
  // termina no dia De: entra. Começa no dia Até: entra.
  assert.deepEqual(ids(filtrarPorPeriodo(periodos, "2026-12-10", "2026-12-10")), ["a", "b", "d"]);
  // termina um dia antes de De e começa um dia depois de Até: ficam de fora.
  assert.deepEqual(ids(filtrarPorPeriodo(periodos, "2026-12-11", "2026-12-20")), ["b", "d"]);
  assert.deepEqual(ids(filtrarPorPeriodo(periodos, "2026-12-11", "2026-12-20")).includes("a"), false);
  assert.deepEqual(ids(filtrarPorPeriodo(periodos, "2026-12-21", "2026-12-21")), ["c", "d"]);
  assert.deepEqual(ids(filtrarPorPeriodo(periodos, "2026-12-01", "2026-12-09")), ["a", "d"]);
});

test("com só De ou só Até o outro lado fica aberto, e sem nenhum devolve tudo", () => {
  assert.deepEqual(ids(filtrarPorPeriodo(periodos, "2026-12-21", "")), ["c", "d"]);
  assert.deepEqual(ids(filtrarPorPeriodo(periodos, "", "2026-11-30")), ["d"]);
  assert.deepEqual(ids(filtrarPorPeriodo(periodos, "", "")), ["a", "b", "c", "d"]);
});

test("intervalo invertido é inválido e não filtra nada", () => {
  assert.equal(intervaloValido("2026-12-10", "2026-12-01"), false);
  assert.equal(intervaloValido("2026-12-10", "2026-12-10"), true);
  assert.equal(intervaloValido("2026-12-10", ""), true);
  assert.equal(intervaloValido("", ""), true);
  assert.deepEqual(ids(filtrarPorPeriodo(periodos, "2026-12-10", "2026-12-01")), ["a", "b", "c", "d"]);
});
