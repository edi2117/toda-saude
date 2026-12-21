#!/usr/bin/env node
// Semente de pacientes para o ambiente dev local (Fase A — gestão).
// Idempotente: CPF ou e-mail já existentes são pulados.
//
//   node dev/semente/pacientes.mjs
//   ./dev.sh seed pacientes
//
// Cria ≥35 pacientes variados (ativos/inativos, com/sem CNS, com/sem convênio,
// nomes com e sem acento) para exercitar lista, paginação e filtros.
// Conta demo cidadão `paciente`/`paciente` fica para a Fase B.
//
// Variáveis: API_URL (http://localhost:4010), AUTENTICACAO_URL (http://localhost:4020),
// SEMENTE_LOGIN e SEMENTE_SENHA (gestao / gestao).

const api = (process.env.API_URL ?? "http://localhost:4010").replace(/\/$/, "");
const autenticacao = (process.env.AUTENTICACAO_URL ?? "http://localhost:4020").replace(/\/$/, "");
const login = process.env.SEMENTE_LOGIN ?? "gestao";
const senha = process.env.SEMENTE_SENHA ?? "gestao";
const CLIENTE_SEMENTE = "95c1e000-0000-4000-8000-000000000095";

function gerarCpfValido(semente) {
  const base = String(100000000 + (semente % 899999999))
    .padStart(9, "0")
    .split("")
    .map(Number);
  let soma = 0;
  for (let i = 0; i < 9; i += 1) soma += base[i] * (10 - i);
  let d1 = (soma * 10) % 11;
  if (d1 === 10) d1 = 0;
  const com1 = [...base, d1];
  soma = 0;
  for (let i = 0; i < 10; i += 1) soma += com1[i] * (11 - i);
  let d2 = (soma * 10) % 11;
  if (d2 === 10) d2 = 0;
  return [...com1, d2].join("");
}

function cnsDe(indice) {
  return String(700000000000000 + indice).padStart(15, "0");
}

const NOMES = [
  "Maria Aparecida dos Santos",
  "José Carlos Oliveira",
  "Ana Paula Ribeiro",
  "João Pedro Almeida",
  "Francisca Conceição Lima",
  "Antônio Marcos Ferreira",
  "Lucia Helena Souza",
  "Carlos Eduardo Nascimento",
  "Beatriz Gonçalves Rocha",
  "Rafael Augusto Mendes",
  "Juliana Cristina Barbosa",
  "Pedro Henrique Carvalho",
  "Camila Fernanda Araujo",
  "Bruno Vinícius Teixeira",
  "Patrícia Regina Duarte",
  "Gabriel Luís Moreira",
  "Amanda Jéssica Pinto",
  "Felipe Rodrigo Correia",
  "Larissa Michelle Ramos",
  "Diego Alexandre Vieira",
  "Renata Cláudia Freitas",
  "Thiago Roberto Campos",
  "Sônia Regina Batista",
  "Marcelo Antônio Silveira",
  "Eliane Fátima Cardoso",
  "Rodrigo César Monteiro",
  "Vanessa Cristina Lopes",
  "André Luiz Guimarães",
  "Priscila Danielle Castro",
  "Eduardo Fábio Nogueira",
  "Márcia Helena Pires",
  "Leandro José Moura",
  "Tatiane Alessandra Dias",
  "Wellington Paulo Xavier",
  "Cristiane Aparecida Melo",
  "Fábio Henrique Borges",
  "Daniela Beatriz Cunha",
  "Alexandre Sérgio Azevedo",
  "Simone Aparecida Rezende",
  "Igor Mateus Cavalcante",
];

const BAIRROS = [
  ["Rua XV de Novembro", "Centro"],
  ["Av. São João", "São João"],
  ["Rua das Palmeiras", "Bela Vista"],
  ["Av. Brasil", "Vila Nova"],
  ["Rua Santa Luzia", "Santa Luzia"],
  ["Rua dos Ipês", "Recanto Verde"],
  ["Av. do Sol", "Morada do Sol"],
  ["Rua Pamplona", "Jardim Paulista"],
];

const PLANOS = [
  "SUS — Atenção Primária Municipal",
  "Unimed Regional",
  "Bradesco Saúde",
  "SulAmérica Saúde",
  "Amil Saúde",
];

const SEXOS = ["feminino", "masculino", "outro", null];
const TIPOS = ["A+", "A-", "B+", "O+", "O-", "AB+", null];

function nascimentoDe(indice) {
  const ano = 1948 + (indice % 55);
  const mes = String((indice % 12) + 1).padStart(2, "0");
  const dia = String((indice % 27) + 1).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function pacientesBase() {
  return NOMES.map((nome, i) => {
    const [logradouro, bairro] = BAIRROS[i % BAIRROS.length];
    const cpf = gerarCpfValido(7_000_100 + i);
    const email = `paciente.semente.${String(i + 1).padStart(2, "0")}@exemplo.saude.local`;
    return {
      nome,
      nascimento: nascimentoDe(i),
      cpf,
      telefone: `1199${String(1000000 + i).slice(-7)}`,
      email,
      sexo: SEXOS[i % SEXOS.length],
      tipoSanguineo: TIPOS[i % TIPOS.length],
      cns: i % 4 === 0 ? null : cnsDe(i + 1),
      cep: `01${String(100000 + i).padStart(6, "0").slice(-6)}`,
      logradouro,
      numero: String(10 + i * 3),
      complemento: i % 5 === 0 ? `Apto ${i + 1}` : null,
      bairro,
      municipio: "São Paulo",
      uf: "SP",
      inativar: i % 9 === 0,
      convenio: i % 3 === 0
        ? {
            plano: PLANOS[i % PLANOS.length],
            numeroCarteira: `CART-${10000 + i}`,
            titular: i % 6 === 0 ? null : nome,
            validade: `${2027 + (i % 3)}-${String((i % 9) + 1).padStart(2, "0")}-15`,
            ativo: i % 7 !== 0,
          }
        : null,
    };
  });
}

async function json(resposta) {
  const texto = await resposta.text();
  try {
    return texto ? JSON.parse(texto) : null;
  } catch {
    return null;
  }
}

async function main() {
  const entrada = await fetch(`${autenticacao}/v1/sessoes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ login, senha }),
  }).catch(() => null);
  if (!entrada) {
    throw new Error(`O serviço de autenticação não respondeu em ${autenticacao}. O ambiente dev está no ar?`);
  }
  const sessao = await json(entrada);
  if (!entrada.ok || !sessao?.token) {
    throw new Error(`Login "${login}" recusado (HTTP ${entrada.status}).`);
  }
  const cabecalho = {
    authorization: `Bearer ${sessao.token}`,
    "content-type": "application/json",
  };

  const lista = await fetch(`${api}/pacientes`, { headers: { authorization: cabecalho.authorization } }).catch(
    () => null,
  );
  if (!lista?.ok) {
    throw new Error(`Não consegui listar pacientes em ${api} (HTTP ${lista?.status ?? "sem resposta"}).`);
  }
  const atuais = await json(lista);
  const cpfs = new Set(atuais.map((p) => String(p.cpf).replace(/\D/g, "")));
  const emails = new Set(atuais.map((p) => String(p.email).toLowerCase()));

  const lote = pacientesBase();
  if (lote.length < 35) throw new Error(`Semente precisa de ≥35 pacientes; gerou ${lote.length}.`);

  let criados = 0;
  for (const item of lote) {
    if (cpfs.has(item.cpf) || emails.has(item.email.toLowerCase())) {
      console.log(`já existe  ${item.nome}`);
      continue;
    }
    const corpo = {
      nome: item.nome,
      nascimento: item.nascimento,
      cpf: item.cpf,
      telefone: item.telefone,
      email: item.email,
      sexo: item.sexo,
      tipoSanguineo: item.tipoSanguineo,
      cns: item.cns,
      cep: item.cep,
      logradouro: item.logradouro,
      numero: item.numero,
      complemento: item.complemento,
      bairro: item.bairro,
      municipio: item.municipio,
      uf: item.uf,
      criarAcesso: false,
      clienteId: CLIENTE_SEMENTE,
    };
    const resposta = await fetch(`${api}/pacientes`, {
      method: "POST",
      headers: cabecalho,
      body: JSON.stringify(corpo),
    });
    const criado = await json(resposta);
    if (!resposta.ok) {
      throw new Error(
        `Falha ao criar "${item.nome}" (HTTP ${resposta.status}): ${criado?.mensagem ?? "sem mensagem"}`,
      );
    }
    criados += 1;
    cpfs.add(item.cpf);
    emails.add(item.email.toLowerCase());

    if (item.convenio) {
      const conv = await fetch(`${api}/pacientes/${criado.id}/convenio`, {
        method: "PUT",
        headers: cabecalho,
        body: JSON.stringify(item.convenio),
      });
      if (!conv.ok) {
        const erro = await json(conv);
        throw new Error(
          `Paciente criado, mas convênio falhou para "${item.nome}" (HTTP ${conv.status}): ${erro?.mensagem ?? "sem mensagem"}`,
        );
      }
    }

    if (item.inativar) {
      const sit = await fetch(`${api}/pacientes/${criado.id}/situacao`, {
        method: "PATCH",
        headers: cabecalho,
        body: JSON.stringify({ situacao: "inativo", motivo: "Semente — caso inativo para filtros" }),
      });
      if (!sit.ok) {
        const erro = await json(sit);
        throw new Error(
          `Paciente criado, mas inativação falhou para "${item.nome}" (HTTP ${sit.status}): ${erro?.mensagem ?? "sem mensagem"}`,
        );
      }
    }

    console.log(`criado     ${item.nome}`);
  }

  console.log(`\n${criados} paciente(s) criado(s), ${lote.length - criados} já existia(m). Total no lote: ${lote.length}.`);
}

main().catch((erro) => {
  console.error(erro.message);
  process.exit(1);
});
