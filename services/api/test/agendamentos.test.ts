import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import {
  agendarPacienteNoSlot,
  atribuirMedicoPeriodo,
  listarMedicosAgendamento,
  listarSlotsAgendamento,
  removerMedicoDoSlot,
  salvarLoteAgendamento,
} from "../src/agendamentos/agendamentos.service.ts";
import { ErroHttp } from "../src/auth/erro.ts";
import type { PortasAutenticacao, UsuarioAdmin } from "../src/auth/portas.ts";
import { migrar } from "../src/db/migrate.ts";
import { criarPool } from "../src/db/pool.ts";
import { abrirBancoDescartavel } from "./banco-descartavel.ts";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const CLIENTE_A = "95c1e000-0000-4000-8000-000000000095";
const CLIENTE_B = "95c1e000-0000-4000-8000-000000000096";

let banco: Awaited<ReturnType<typeof abrirBancoDescartavel>>;
let pool: Pool;

const contas = new Map<string, UsuarioAdmin>();
const tokens = new Map<string, string>();

const portas: PortasAutenticacao = {
  async verificarToken(token: string) {
    const sub = tokens.get(token);
    if (!sub) return null;
    const c = contas.get(sub);
    if (!c) return null;
    return { sub, email: c.email, name: c.nome, papeis: c.papeis };
  },
  async lerUsuario(sub: string) {
    const c = contas.get(sub);
    if (!c) throw new ErroHttp(404, "Conta não encontrada.");
    return c;
  },
  async criarUsuario() {
    throw new Error("não usado");
  },
  async apagarUsuario() {
    throw new Error("não usado");
  },
  async atualizarLogin() {
    throw new Error("não usado");
  },
  async emitirSenhaTemporaria() {
    throw new Error("não usado");
  },
  async lerAcoesRequeridas() {
    return [];
  },
};

function registrarConta(opts: {
  token: string;
  email: string;
  nome: string;
  papeis: string[];
}): string {
  const sub = randomUUID();
  contas.set(sub, {
    id: sub,
    email: opts.email,
    nome: opts.nome,
    username: opts.email,
    papeis: opts.papeis,
    senhaTemporaria: false,
  });
  tokens.set(opts.token, sub);
  return sub;
}

async function criarUsuarioLocal(opts: {
  sub: string;
  email: string;
  nome: string;
  tipo: string;
  perfil: string;
  clienteId: string | null;
}): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
     values ($1, $2, $3, $4, $5, 'ativo', $6, $7)`,
    [id, opts.sub, opts.email, opts.nome, opts.tipo, opts.perfil, opts.clienteId],
  );
  return id;
}

let unidadeA = "";
let unidadeB = "";
let medicoA = "";
let medicoB = "";
let pacienteA1 = "";
let pacienteA2 = "";
let pacienteB = "";

before(async () => {
  banco = await abrirBancoDescartavel("agendamentos");
  pool = criarPool(banco.url);
  await migrar(pool, raiz);

  await pool.query(
    `insert into cliente (id, nome, tipo)
     values ($1, 'Cliente B Teste', 'municipio')
     on conflict do nothing`,
    [CLIENTE_B],
  );

  // Admin, Gestor A, Gestor B, Profissional (sem permissão de gestão)
  const subAdmin = registrarConta({
    token: "tk-admin",
    email: "admin@agend.local",
    nome: "Admin",
    papeis: ["gestao"],
  });
  await criarUsuarioLocal({
    sub: subAdmin,
    email: "admin@agend.local",
    nome: "Admin",
    tipo: "administrador",
    perfil: "admin",
    clienteId: null,
  });

  const subGestorA = registrarConta({
    token: "tk-gestor-a",
    email: "gestor.a@agend.local",
    nome: "Gestor A",
    papeis: ["gestao_unidade"],
  });
  await criarUsuarioLocal({
    sub: subGestorA,
    email: "gestor.a@agend.local",
    nome: "Gestor A",
    tipo: "gestor",
    perfil: "gestor",
    clienteId: CLIENTE_A,
  });

  const subGestorB = registrarConta({
    token: "tk-gestor-b",
    email: "gestor.b@agend.local",
    nome: "Gestor B",
    papeis: ["gestao_unidade"],
  });
  await criarUsuarioLocal({
    sub: subGestorB,
    email: "gestor.b@agend.local",
    nome: "Gestor B",
    tipo: "gestor",
    perfil: "gestor",
    clienteId: CLIENTE_B,
  });

  const subProf = registrarConta({
    token: "tk-prof",
    email: "prof@agend.local",
    nome: "Profissional Comum",
    papeis: ["medicina"],
  });
  await criarUsuarioLocal({
    sub: subProf,
    email: "prof@agend.local",
    nome: "Profissional Comum",
    tipo: "profissional",
    perfil: "profissional",
    clienteId: CLIENTE_A,
  });

  unidadeA = randomUUID();
  unidadeB = randomUUID();
  await pool.query(
    `insert into unidade (id, nome, endereco, telefone, email, horario_de_funcionamento, cliente_id)
     values
       ($1, 'Unidade Centro', 'Rua A, 10', '11999990000', 'centro@ubs.local', '08h-17h', $3),
       ($2, 'Unidade B', 'Rua B, 20', '11999990001', 'b@ubs.local', '08h-17h', $4)`,
    [unidadeA, unidadeB, CLIENTE_A, CLIENTE_B],
  );

  const subMedA = randomUUID();
  const userMedA = await criarUsuarioLocal({
    sub: subMedA,
    email: "carlos@med.local",
    nome: "Dr. Carlos Silva",
    tipo: "profissional",
    perfil: "profissional",
    clienteId: CLIENTE_A,
  });
  medicoA = randomUUID();
  await pool.query(
    `insert into profissional (id, usuario_id, cbo, papel, conselho, numero_conselho, uf_conselho, unidade, equipe, microarea, cpf, cliente_id)
     values ($1, $2, '225130', 'medicina', 'CRM', '12345', 'SP', 'Unidade Centro', '', '', '12345678909', $3)`,
    [medicoA, userMedA, CLIENTE_A],
  );

  const subMedB = randomUUID();
  const userMedB = await criarUsuarioLocal({
    sub: subMedB,
    email: "ana.b@med.local",
    nome: "Dra. Ana Cliente B",
    tipo: "profissional",
    perfil: "profissional",
    clienteId: CLIENTE_B,
  });
  medicoB = randomUUID();
  await pool.query(
    `insert into profissional (id, usuario_id, cbo, papel, conselho, numero_conselho, uf_conselho, unidade, equipe, microarea, cpf, cliente_id)
     values ($1, $2, '225130', 'medicina', 'CRM', '67890', 'SP', 'Unidade B', '', '', '98765432100', $3)`,
    [medicoB, userMedB, CLIENTE_B],
  );

  pacienteA1 = randomUUID();
  pacienteA2 = randomUUID();
  pacienteB = randomUUID();
  await pool.query(
    `insert into paciente (id, nome, nascimento, cpf, telefone, email, logradouro, numero, bairro, municipio, origem, situacao, cliente_id)
     values
       ($1, 'Maria Aparecida Santos', '1990-05-10', '11122233344', '11988881111', 'maria@pac.local', 'Rua 1', '10', 'Centro', 'São Paulo', 'equipe', 'ativo', $4),
       ($2, 'João Pedro Ferreira', '1985-08-20', '22233344455', '11977772222', 'joao@pac.local', 'Rua 2', '20', 'Centro', 'São Paulo', 'equipe', 'ativo', $4),
       ($3, 'Paciente Cliente B', '1992-01-01', '33344455566', '11966663333', 'b@pac.local', 'Rua 3', '30', 'Sul', 'Campinas', 'equipe', 'ativo', $5)`,
    [pacienteA1, pacienteA2, pacienteB, CLIENTE_A, CLIENTE_B],
  );
});

after(async () => {
  await pool?.end();
  await banco?.apagar();
});

test("profissional sem papel de gestão recebe 403", async () => {
  await assert.rejects(
    () =>
      listarSlotsAgendamento("Bearer tk-prof", { pool, portas }, {
        unidadeId: unidadeA,
        especialidade: "Clínica Geral",
      }),
    (err: unknown) => err instanceof ErroHttp && err.status === 403,
  );
});

test("busca médicos por Nome, CPF ou CRM respeitando isolamento de cliente", async () => {
  const porNome = await listarMedicosAgendamento("Bearer tk-gestor-a", { pool, portas }, { q: "Carlos" });
  assert.equal(porNome.length, 1);
  assert.equal(porNome[0]!.id, medicoA);
  assert.equal(porNome[0]!.crm, "12345-SP");

  const porCpf = await listarMedicosAgendamento("Bearer tk-gestor-a", { pool, portas }, { q: "123.456.789-09" });
  assert.equal(porCpf.length, 1);
  assert.equal(porCpf[0]!.id, medicoA);

  const porCrm = await listarMedicosAgendamento("Bearer tk-gestor-a", { pool, portas }, { q: "12345-SP" });
  assert.equal(porCrm.length, 1);

  // Gestor A não vê médico do Cliente B
  const outro = await listarMedicosAgendamento("Bearer tk-gestor-a", { pool, portas }, { q: "Cliente B" });
  assert.equal(outro.length, 0);
});

test("criar lote com exclusão de sábado e domingo, agendar paciente e atualizar sem duplicar nem perder paciente", async () => {
  // 2027-01-01 (sex), 2027-01-02 (sab), 2027-01-03 (dom), 2027-01-04 (seg)
  const lote1 = await salvarLoteAgendamento("Bearer tk-gestor-a", { pool, portas }, {
    unidadeId: unidadeA,
    especialidade: "Clínica Geral",
    dataInicio: "2027-01-01",
    dataFim: "2027-01-04",
    excluirSabado: true,
    excluirDomingo: true,
    horaInicio: "08:00",
    horaFim: "10:00",
    duracaoMin: 30,
    medicoId: medicoA,
  });

  assert.equal(lote1.diasCriados, 2);
  assert.equal(lote1.diasAtualizados, 0);
  assert.deepEqual(lote1.datas, ["2027-01-01", "2027-01-04"]);

  const slots1 = await listarSlotsAgendamento("Bearer tk-gestor-a", { pool, portas }, {
    unidadeId: unidadeA,
    especialidade: "Clínica Geral",
  });
  assert.equal(slots1.length, 8); // 4 horários x 2 dias
  assert.equal(slots1[0]!.medicoId, medicoA);

  // Agenda paciente no primeiro slot (2027-01-01 08:00)
  const agendado = await agendarPacienteNoSlot(
    "Bearer tk-gestor-a",
    { pool, portas },
    slots1[0]!.id,
    { pacienteId: pacienteA1 },
  );
  assert.equal(agendado.pacienteId, pacienteA1);
  assert.equal(agendado.pacienteNome, "Maria Aparecida Santos");

  // Atualiza o mesmo período SEM médico selecionado: não duplica, preserva paciente, remove médicos em lote!
  const lote2 = await salvarLoteAgendamento("Bearer tk-gestor-a", { pool, portas }, {
    unidadeId: unidadeA,
    especialidade: "Clínica Geral",
    dataInicio: "2027-01-01",
    dataFim: "2027-01-04",
    excluirSabado: true,
    excluirDomingo: true,
    horaInicio: "08:00",
    horaFim: "10:00",
    duracaoMin: 30,
    medicoId: null,
  });
  assert.equal(lote2.diasCriados, 0);
  assert.equal(lote2.diasAtualizados, 2);

  const slots2 = await listarSlotsAgendamento("Bearer tk-gestor-a", { pool, portas }, {
    unidadeId: unidadeA,
    especialidade: "Clínica Geral",
  });
  assert.equal(slots2.length, 8); // zero duplicação
  assert.ok(slots2.every((s) => s.medicoId === null)); // médicos removidos em lote
  const slot08 = slots2.find((s) => s.data === "2027-01-01" && s.horario === "08:00");
  assert.equal(slot08?.pacienteId, pacienteA1); // paciente preservado!
});

test("atribuir médico ao período e remover médico de um único horário preservando paciente", async () => {
  const res = await atribuirMedicoPeriodo("Bearer tk-gestor-a", { pool, portas }, {
    unidadeId: unidadeA,
    especialidade: "Clínica Geral",
    dataInicio: "2027-01-01",
    dataFim: "2027-01-01",
    horaInicio: "08:00",
    horaFim: "10:00",
    duracaoMin: 30,
    medicoId: medicoA,
  });
  assert.equal(res.diasAtualizados, 1);
  assert.equal(res.slotsAtualizados, 4);

  const slots = await listarSlotsAgendamento("Bearer tk-gestor-a", { pool, portas }, {
    unidadeId: unidadeA,
    especialidade: "Clínica Geral",
  });
  const alvo = slots.find((s) => s.data === "2027-01-01" && s.horario === "08:00")!;
  assert.equal(alvo.medicoId, medicoA);
  assert.equal(alvo.pacienteId, pacienteA1);

  // Botão ×: remove apenas o médico daquele horário, mantém slot e paciente
  const semMedico = await removerMedicoDoSlot("Bearer tk-gestor-a", { pool, portas }, alvo.id);
  assert.equal(semMedico.medicoId, null);
  assert.equal(semMedico.pacienteId, pacienteA1);

  // Outro slot do mesmo dia continua com o médico
  const outro = (
    await listarSlotsAgendamento("Bearer tk-gestor-a", { pool, portas }, {
      unidadeId: unidadeA,
      especialidade: "Clínica Geral",
    })
  ).find((s) => s.data === "2027-01-01" && s.horario === "08:30")!;
  assert.equal(outro.medicoId, medicoA);
});

test("isolamento entre clientes bloqueia acesso cruzado de gestor B e vínculo de médico/paciente de outro cliente", async () => {
  // Gestor B não acessa slots da unidade A
  await assert.rejects(
    () =>
      listarSlotsAgendamento("Bearer tk-gestor-b", { pool, portas }, {
        unidadeId: unidadeA,
        especialidade: "Clínica Geral",
      }),
    (err: unknown) => err instanceof ErroHttp && err.status === 404,
  );

  // Admin não pode vincular médico do Cliente B na unidade do Cliente A
  await assert.rejects(
    () =>
      salvarLoteAgendamento("Bearer tk-admin", { pool, portas }, {
        unidadeId: unidadeA,
        especialidade: "Cardiologia",
        dataInicio: "2027-01-05",
        dataFim: "2027-01-05",
        horaInicio: "08:00",
        horaFim: "09:00",
        duracaoMin: 30,
        medicoId: medicoB,
      }),
    (err: unknown) => err instanceof ErroHttp && err.status === 404,
  );

  // Gestor A não pode agendar paciente do Cliente B em slot da Unidade A
  const slotsA = await listarSlotsAgendamento("Bearer tk-gestor-a", { pool, portas }, {
    unidadeId: unidadeA,
    especialidade: "Clínica Geral",
  });
  await assert.rejects(
    () =>
      agendarPacienteNoSlot("Bearer tk-gestor-a", { pool, portas }, slotsA[1]!.id, {
        pacienteId: pacienteB,
      }),
    (err: unknown) => err instanceof ErroHttp && err.status === 404,
  );

  // Alterar paciente no mesmo cliente funciona
  const alterado = await agendarPacienteNoSlot(
    "Bearer tk-gestor-a",
    { pool, portas },
    slotsA[1]!.id,
    { pacienteId: pacienteA2 },
  );
  assert.equal(alterado.pacienteId, pacienteA2);
});
