import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  calcularKpisSlots,
  datasUnicasOrdenadas,
  filtrarMedicos,
  filtrarPacientes,
  formatarCpf,
  formatarDataBR,
  gerarDatasNoPeriodo,
  rotuloDataChip,
  statusDiaCalendario,
} from "../app/cadastros/agendamentos/logica.ts";

test("gerarDatasNoPeriodo aplica exclusões de sábado e domingo", () => {
  // 2026-12-31 (qui), 2027-01-01 (sex), 2027-01-02 (sab), 2027-01-03 (dom), 2027-01-04 (seg)
  assert.deepEqual(gerarDatasNoPeriodo("2026-12-31", "2027-01-04", false, false), [
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
    "2027-01-04",
  ]);
  assert.deepEqual(gerarDatasNoPeriodo("2026-12-31", "2027-01-04", true, false), [
    "2026-12-31",
    "2027-01-01",
    "2027-01-03",
    "2027-01-04",
  ]);
  assert.deepEqual(gerarDatasNoPeriodo("2026-12-31", "2027-01-04", true, true), [
    "2026-12-31",
    "2027-01-01",
    "2027-01-04",
  ]);
  assert.deepEqual(gerarDatasNoPeriodo("2027-01-05", "2027-01-01", false, false), []);
});

test("filtrarMedicos busca por Nome, CPF (com ou sem máscara) e CRM", () => {
  const medicos = [
    { id: "1", nome: "Dr. Carlos Silva", cpf: "12345678900", crm: "12345-SP", numeroConselho: "12345" },
    { id: "2", nome: "Dra. Ana Souza", cpf: "23456789011", crm: "67890-SP", numeroConselho: "67890" },
  ];
  assert.equal(filtrarMedicos(medicos, "carlos").length, 1);
  assert.equal(filtrarMedicos(medicos, "234.567.890-11")[0]?.id, "2");
  assert.equal(filtrarMedicos(medicos, "12345678900")[0]?.id, "1");
  assert.equal(filtrarMedicos(medicos, "67890-SP")[0]?.id, "2");
  assert.equal(filtrarMedicos(medicos, "inexistente").length, 0);
});

test("filtrarPacientes busca por Nome e CPF", () => {
  const pacientes = [
    { id: "p1", nome: "Maria Aparecida Santos", cpf: "11122233344" },
    { id: "p2", nome: "João Pedro Ferreira", cpf: "22233344455" },
  ];
  assert.equal(filtrarPacientes(pacientes, "maria")[0]?.id, "p1");
  assert.equal(filtrarPacientes(pacientes, "222.333.444-55")[0]?.id, "p2");
  assert.equal(filtrarPacientes(pacientes, "22233344455")[0]?.id, "p2");
});

test("KPIs e status do calendário calculam disponibilidade corretamente", () => {
  const slots = [
    { data: "2027-01-01", medicoId: "m1", pacienteId: "p1" },
    { data: "2027-01-01", medicoId: null, pacienteId: null },
    { data: "2027-01-02", medicoId: "m1", pacienteId: "p2" },
  ];
  assert.deepEqual(calcularKpisSlots(slots), { totalSlots: 3, atendimentoLivre: 1 });
  assert.equal(statusDiaCalendario(slots, "2027-01-01"), "disponivel");
  assert.equal(statusDiaCalendario(slots, "2027-01-02"), "ocupado");
  assert.equal(statusDiaCalendario(slots, "2027-01-03"), "sem_agenda");
  assert.deepEqual(datasUnicasOrdenadas(slots), ["2027-01-01", "2027-01-02"]);
  assert.equal(formatarCpf("11122233344"), "111.222.333-44");
  assert.equal(formatarDataBR("2027-01-04"), "04/01/2027");
  assert.equal(rotuloDataChip("2027-01-01", "2027-01-01", "2027-01-02"), "Hoje (01/01/2027)");
  assert.equal(rotuloDataChip("2027-01-02", "2027-01-01", "2027-01-02"), "Amanhã (02/01/2027)");
});

test("menu lateral e telas respeitam estrutura e regras da especificação #110", () => {
  const menu = readFileSync("apps/gestao/app/cadastros/pacientes/shell-administracao.tsx", "utf8");
  assert.ok(menu.includes("Agendamentos"));
  assert.ok(menu.includes("Criar Horário / Add Médico"));
  assert.ok(menu.includes("Agendar Paciente"));
  assert.ok(menu.includes("/cadastros/agendamentos"));
  assert.ok(menu.includes("/cadastros/agendamentos/agendar"));

  const painel = readFileSync("apps/gestao/app/cadastros/agendamentos/painel-agendamentos.tsx", "utf8");
  assert.ok(painel.includes("Total de Slots"));
  assert.ok(painel.includes("Atendimento Livre"));
  assert.equal(painel.includes("Médico disponível para paciente agendado"), false);
  // KPIs acima dos filtros de Unidade e Especialidade
  assert.ok(painel.indexOf("Total de Slots") < painel.indexOf("Unidade de Atendimento"));
  // Período da Agenda acima de Horário e Duração da Consulta
  assert.ok(painel.indexOf("Período da Agenda") < painel.indexOf("Horário e Duração da Consulta"));
  // Modal trava Unidade e Especialidade
  assert.ok(painel.includes('id="modalPatientUnit"'));
  assert.ok(painel.includes('id="modalPatientSpecialty"'));
  assert.ok(painel.includes("disabled"));
  assert.ok(painel.includes("readOnly"));
});
