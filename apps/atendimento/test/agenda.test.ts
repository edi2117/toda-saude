import assert from "node:assert/strict";
import { test } from "node:test";
import type { Agenda } from "@todasaude/api-client";
import { eventosDaAgenda, formatarCpf, formatarMomento } from "../app/agenda/eventos.ts";

const profissional = {
  id: "p1",
  nome: "Ana Teste",
  papel: "enfermagem",
  cbo: "223505",
  especialidade: "Enfermeiro",
  agendavel: true,
};

const agendamento = {
  id: "a1",
  inicio: "2027-01-04T09:00",
  fim: "2027-01-04T09:30",
  paciente: { id: "c1", nome: "Paciente Fictício" },
  profissional: { id: "p1", nome: "Ana Teste", cbo: "223505", especialidade: "Enfermeiro" },
};

const vazia: Agenda = {
  agora: "2027-01-04T07:00",
  profissional,
  intervalos: [],
  bloqueios: [],
  agendamentos: [],
  livres: [],
};

test("horário livre vira evento acionável de 30 minutos", () => {
  const [evento, ...resto] = eventosDaAgenda({ ...vazia, livres: ["2027-01-04T08:30"] });
  assert.equal(resto.length, 0);
  assert.equal(evento.title, "Livre");
  assert.equal(evento.className, "livre");
  assert.equal(evento.interactive, true);
  assert.equal(evento.start, "2027-01-04T08:30");
  assert.equal(evento.end, "2027-01-04T09:00");
  assert.equal(evento.extendedProps.agendamento, undefined);
});

test("o último horário do ano termina no ano seguinte", () => {
  const [evento] = eventosDaAgenda({ ...vazia, livres: ["2026-12-31T23:30"] });
  assert.equal(evento.end, "2027-01-01T00:00");
});

test("consulta marcada vira evento acionável com o nome do paciente", () => {
  const [evento] = eventosDaAgenda({ ...vazia, agendamentos: [agendamento] });
  assert.equal(evento.title, "Paciente Fictício");
  assert.equal(evento.className, "ocupado");
  assert.equal(evento.interactive, true);
  assert.equal(evento.start, "2027-01-04T09:00");
  assert.equal(evento.end, "2027-01-04T09:30");
  assert.equal(evento.extendedProps.agendamento, agendamento);
});

test("bloqueio não é acionável e mostra o motivo quando há", () => {
  const periodo = { inicio: "2027-01-04T13:00", fim: "2027-01-05T17:00" };
  const eventos = eventosDaAgenda({
    ...vazia,
    bloqueios: [
      { id: "b1", ...periodo, motivo: null },
      { id: null, ...periodo, motivo: "Consulta em outra unidade" },
    ],
  });
  assert.deepEqual(
    eventos.map(({ title }) => title),
    ["Bloqueado", "Bloqueado: Consulta em outra unidade"],
  );
  for (const evento of eventos) {
    assert.equal(evento.className, "bloqueado");
    assert.equal(evento.interactive, false);
    assert.equal(evento.start, periodo.inicio);
    assert.equal(evento.end, periodo.fim);
  }
});

test("agenda vazia não tem evento", () => {
  assert.deepEqual(eventosDaAgenda(vazia), []);
});

test("formatarCpf pontua os onze dígitos e preserva o zero à esquerda", () => {
  assert.equal(formatarCpf("01234567890"), "012.345.678-90");
});

test("formatarMomento mostra a hora de parede", () => {
  assert.equal(formatarMomento("2027-01-04T09:00"), "seg., 04/01/2027, 09:00");
  assert.equal(formatarMomento("2027-01-04T00:00"), "seg., 04/01/2027, 00:00");
  assert.equal(formatarMomento("2026-12-31T23:30"), "qui., 31/12/2026, 23:30");
});
