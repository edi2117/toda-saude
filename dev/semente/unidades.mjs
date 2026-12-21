#!/usr/bin/env node
// Semente de unidades de saúde para o ambiente dev local. Pode rodar quantas vezes quiser:
// unidade com nome ou e-mail que já existe é pulada.
//
//   node dev/semente/unidades.mjs
//
// Cria 45 unidades (3 páginas de 20 na gestão: 20 + 20 + 5), com tipos variados (UBS, USF,
// CAPS, UPA, Policlínica, CEO, Farmácia e Vigilância), nomes com e sem acento, com e sem foto
// e com e sem responsável, para exercitar busca, paginação e estados vazios da tabela.
//
// Variáveis: API_URL (http://localhost:4010), AUTENTICACAO_URL (http://localhost:4020),
// SEMENTE_LOGIN e SEMENTE_SENHA (gestao / gestao).
import { deflateSync } from "node:zlib";

const api = (process.env.API_URL ?? "http://localhost:4010").replace(/\/$/, "");
const autenticacao = (process.env.AUTENTICACAO_URL ?? "http://localhost:4020").replace(/\/$/, "");
const login = process.env.SEMENTE_LOGIN ?? "gestao";
const senha = process.env.SEMENTE_SENHA ?? "gestao";
const CLIENTE_SEMENTE = "95c1e000-0000-4000-8000-000000000095";

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function bloco(tipo, dados) {
  const cabecalho = Buffer.alloc(8);
  cabecalho.writeUInt32BE(dados.length, 0);
  cabecalho.write(tipo, 4, "ascii");
  const fim = Buffer.alloc(4);
  fim.writeUInt32BE(crc32(Buffer.concat([cabecalho.subarray(4), dados])), 0);
  return Buffer.concat([cabecalho, dados, fim]);
}

function png(corA, corB, largura = 320, altura = 200) {
  const linhas = Buffer.alloc((largura * 3 + 1) * altura);
  for (let y = 0; y < altura; y++) {
    const inicio = y * (largura * 3 + 1);
    for (let x = 0; x < largura; x++) {
      const faixa = Math.floor((x + y) / 32) % 2 === 0 ? corA : corB;
      linhas.set(faixa, inicio + 1 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco("IHDR", ihdr),
    bloco("IDAT", deflateSync(linhas)),
    bloco("IEND", Buffer.alloc(0)),
  ]);
}

const PALETAS = [
  [[30, 136, 229], [187, 222, 251]],
  [[67, 160, 71], [200, 230, 201]],
  [[0, 137, 123], [178, 223, 219]],
  [[251, 140, 0], [255, 224, 178]],
  [[123, 31, 162], [225, 190, 231]],
  [[216, 27, 96], [248, 187, 208]],
  [[2, 119, 189], [179, 229, 252]],
  [[84, 110, 122], [207, 216, 220]],
];

const HORARIOS_APS = [
  "Seg a Sex, 7h às 17h",
  "Seg a Sex, 7h às 19h",
  "Seg a Sex, 7h às 21h (horário estendido)",
  "Seg a Sex, 8h às 17h · Sáb, 8h às 12h",
];

const RESPONSAVEIS = [
  "Dra. Ana Paula Ribeiro",
  "Enf. Carlos Eduardo Lima",
  "Dra. Mariana Costa Alves",
  "Enf. Roberto Nascimento",
  "Dr. Henrique Albuquerque",
  "Enf. Juliana Martins Souza",
  "Dra. Fernanda Oliveira Santos",
  "Enf. Paulo César Ferreira",
  "Dra. Camila Teixeira Rocha",
  "Enf. Luciana Mendes Araújo",
];

// 24 UBS -> buscar "UBS" devolve 24 resultados (2 páginas: 20 + 4).
const BAIRROS_UBS = [
  ["UBS Centro", "Rua XV de Novembro, 210 — Centro", "ubs.centro"],
  ["UBS São João", "Av. São João, 845 — São João", "ubs.saojoao"],
  ["UBS Conceição", "Rua Nossa Senhora da Conceição, 120 — Conceição", "ubs.conceicao"],
  ["UBS Jardim América", "Rua Estados Unidos, 430 — Jardim América", "ubs.jardimamerica"],
  ["UBS Esperança", "Rua da Esperança, 95 — Vila Esperança", "ubs.esperanca"],
  ["UBS Vila Nova", "Av. Brasil, 1520 — Vila Nova", "ubs.vilanova"],
  ["UBS Santa Luzia", "Rua Santa Luzia, 310 — Santa Luzia", "ubs.santaluzia"],
  ["UBS São Bento", "Praça São Bento, 44 — São Bento", "ubs.saobento"],
  ["UBS Bela Vista", "Rua das Palmeiras, 670 — Bela Vista", "ubs.belavista"],
  ["UBS Parque Industrial", "Av. das Indústrias, 980 — Parque Industrial", "ubs.parqueindustrial"],
  ["UBS Boa Vista", "Rua Horizonte, 155 — Boa Vista", "ubs.boavista"],
  ["UBS Santo Antônio", "Av. Santo Antônio, 512 — Santo Antônio", "ubs.santoantonio"],
  ["UBS Jardim das Flores", "Rua das Acácias, 78 — Jardim das Flores", "ubs.jardimflores"],
  ["UBS Alto da Serra", "Estrada da Serra, 1340 — Alto da Serra", "ubs.altodaserra"],
  ["UBS Vila Operária", "Rua Primeiro de Maio, 290 — Vila Operária", "ubs.vilaoperaria"],
  ["UBS Jardim Europa", "Rua Lisboa, 405 — Jardim Europa", "ubs.jardimeuropa"],
  ["UBS Morada do Sol", "Av. do Sol, 620 — Morada do Sol", "ubs.moradadosol"],
  ["UBS Santa Cecília", "Rua Santa Cecília, 188 — Santa Cecília", "ubs.santacecilia"],
  ["UBS Novo Horizonte", "Av. Alvorada, 740 — Novo Horizonte", "ubs.novohorizonte"],
  ["UBS Vila Mariana", "Rua Domingos de Morais, 360 — Vila Mariana", "ubs.vilamariana"],
  ["UBS Jardim Paulista", "Rua Pamplona, 515 — Jardim Paulista", "ubs.jardimpaulista"],
  ["UBS Recanto Verde", "Rua dos Ipês, 112 — Recanto Verde", "ubs.recantoverde"],
  ["UBS Água Branca", "Av. Água Branca, 890 — Água Branca", "ubs.aguabranca"],
  ["UBS Campo Limpo", "Estrada do Campo Limpo, 1105 — Campo Limpo", "ubs.campolimpo"],
];

// 12 USF -> buscar "USF" devolve 12 resultados (1 página).
const BAIRROS_USF = [
  ["USF São Cristóvão", "Rua São Cristóvão, 230 — São Cristóvão", "usf.saocristovao"],
  ["USF São José", "Rua São José, 145 — São José", "usf.saojose"],
  ["USF Pedra Branca", "Estrada da Pedra Branca, 410 — Pedra Branca", "usf.pedrabranca"],
  ["USF Ribeirão Verde", "Av. Ribeirão Verde, 775 — Ribeirão Verde", "usf.ribeiraoverde"],
  ["USF Vila União", "Rua da Fraternidade, 88 — Vila União", "usf.vilauniao"],
  ["USF Jardim Primavera", "Rua das Orquídeas, 302 — Jardim Primavera", "usf.primavera"],
  ["USF Córrego Fundo", "Estrada Municipal KM 6 — Zona Rural", "usf.corregofundo"],
  ["USF Lagoa Azul", "Av. Beira Lago, 540 — Lagoa Azul", "usf.lagoaazul"],
  ["USF Monte Castelo", "Rua Monte Castelo, 690 — Monte Castelo", "usf.montecastelo"],
  ["USF Parque das Nações", "Av. das Nações, 1210 — Parque das Nações", "usf.parquenacoes"],
  ["USF Vila São Pedro", "Rua São Pedro, 195 — Vila São Pedro", "usf.vilasaopedro"],
  ["USF Jardim Planalto", "Rua Planalto, 470 — Jardim Planalto", "usf.planalto"],
];

// 9 unidades especializadas / urgência -> total 24 + 12 + 9 = 45 unidades (3 páginas de 20).
const ESPECIALIZADAS = [
  {
    nome: "UPA 24h Norte",
    endereco: "Av. Juscelino Kubitschek, 2400 — Distrito Norte",
    telefone: "(11) 3410-2401",
    email: "upa.norte@saude.municipio.gov.br",
    horarioDeFuncionamento: "24 horas (todos os dias)",
    responsavel: "Dr. Marcelo Vieira Campos",
    comFoto: true,
  },
  {
    nome: "UPA 24h Sul",
    endereco: "Av. Tiradentes, 3150 — Distrito Sul",
    telefone: "(11) 3410-2402",
    email: "upa.sul@saude.municipio.gov.br",
    horarioDeFuncionamento: "24 horas (todos os dias)",
    responsavel: "Dra. Patrícia Gomes Azevedo",
    comFoto: true,
  },
  {
    nome: "CAPS II Centro",
    endereco: "Rua Sete de Setembro, 510 — Centro",
    telefone: "(11) 3410-3101",
    email: "caps.centro@saude.municipio.gov.br",
    horarioDeFuncionamento: "Seg a Sex, 7h às 18h",
    responsavel: "Psic. Renata Figueiredo Barros",
    comFoto: true,
  },
  {
    nome: "CAPS AD Esperança",
    endereco: "Rua Barão do Rio Branco, 890 — Vila Esperança",
    telefone: "(11) 3410-3102",
    email: "caps.ad@saude.municipio.gov.br",
    horarioDeFuncionamento: "Seg a Sex, 7h às 19h",
    responsavel: "Dr. Gustavo Nogueira Prado",
    comFoto: false,
  },
  {
    nome: "CAPS Infantojuvenil Aquarela",
    endereco: "Rua Monteiro Lobato, 175 — Jardim América",
    telefone: "(11) 3410-3103",
    email: "capsi.aquarela@saude.municipio.gov.br",
    horarioDeFuncionamento: "Seg a Sex, 8h às 17h",
    responsavel: "Dra. Sofia Andrade Meireles",
    comFoto: true,
  },
  {
    nome: "Policlínica Municipal",
    endereco: "Av. Independência, 1050 — Centro",
    telefone: "(11) 3410-4000",
    email: "policlinica@saude.municipio.gov.br",
    horarioDeFuncionamento: "Seg a Sex, 7h às 19h · Sáb, 7h às 13h",
    responsavel: "Dr. Eduardo Tavares Monteiro",
    comFoto: true,
  },
  {
    nome: "CEO — Centro de Especialidades Odontológicas",
    endereco: "Rua Marechal Deodoro, 330 — Centro",
    telefone: "(11) 3410-4200",
    email: "ceo.odonto@saude.municipio.gov.br",
    horarioDeFuncionamento: "Seg a Sex, 7h às 18h",
    responsavel: "Dra. Cláudia Vasconcelos Pinto",
    comFoto: true,
  },
  {
    nome: "Farmácia Municipal Central",
    endereco: "Praça da Matriz, 60 — Centro",
    telefone: "(11) 3410-4500",
    email: "farmacia.central@saude.municipio.gov.br",
    horarioDeFuncionamento: "Seg a Sáb, 7h às 20h",
    responsavel: "Farm. Ricardo Moura Silveira",
    comFoto: false,
  },
  {
    nome: "Vigilância em Saúde e Zoonoses",
    endereco: "Av. Perimetral Leste, 1820 — Parque Industrial",
    telefone: "(11) 3410-4800",
    email: "vigilancia@saude.municipio.gov.br",
    horarioDeFuncionamento: "Seg a Sex, 8h às 17h",
    responsavel: null,
    comFoto: false,
  },
];

const unidades = [
  ...BAIRROS_UBS.map(([nome, endereco, slug], i) => ({
    nome,
    endereco,
    telefone: `(11) 3411-${String(1001 + i).padStart(4, "0")}`,
    email: `${slug}@saude.municipio.gov.br`,
    horarioDeFuncionamento: HORARIOS_APS[i % HORARIOS_APS.length],
    responsavel: i % 6 === 5 ? null : RESPONSAVEIS[i % RESPONSAVEIS.length],
    comFoto: i % 3 !== 2,
    cores: PALETAS[i % PALETAS.length],
  })),
  ...BAIRROS_USF.map(([nome, endereco, slug], i) => ({
    nome,
    endereco,
    telefone: `(11) 3412-${String(2001 + i).padStart(4, "0")}`,
    email: `${slug}@saude.municipio.gov.br`,
    horarioDeFuncionamento: HORARIOS_APS[(i + 1) % HORARIOS_APS.length],
    responsavel: i % 5 === 4 ? null : RESPONSAVEIS[(i + 3) % RESPONSAVEIS.length],
    comFoto: i % 3 !== 1,
    cores: PALETAS[(i + 2) % PALETAS.length],
  })),
  ...ESPECIALIZADAS.map((item, i) => ({
    ...item,
    cores: PALETAS[(i + 4) % PALETAS.length],
  })),
];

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
  if (!entrada) throw new Error(`O serviço de autenticação não respondeu em ${autenticacao}. O ambiente dev está no ar?`);
  const sessao = await json(entrada);
  if (!entrada.ok || !sessao?.token) throw new Error(`Login "${login}" recusado (HTTP ${entrada.status}).`);
  const cabecalho = { authorization: `Bearer ${sessao.token}` };

  const lista = await fetch(`${api}/unidades`, { headers: cabecalho }).catch(() => null);
  if (!lista?.ok) throw new Error(`Não consegui listar unidades em ${api} (HTTP ${lista?.status ?? "sem resposta"}).`);
  const atuais = await json(lista);
  const nomesExistentes = new Set(atuais.map((u) => u.nome));
  const emailsExistentes = new Set(atuais.map((u) => u.email.toLowerCase()));

  let criadas = 0;
  for (const unidade of unidades) {
    if (nomesExistentes.has(unidade.nome) || emailsExistentes.has(unidade.email.toLowerCase())) {
      console.log(`já existe  ${unidade.nome}`);
      continue;
    }
    const formulario = new FormData();
    formulario.set("nome", unidade.nome);
    formulario.set("endereco", unidade.endereco);
    formulario.set("telefone", unidade.telefone);
    formulario.set("email", unidade.email);
    formulario.set("horarioDeFuncionamento", unidade.horarioDeFuncionamento);
    formulario.set("clienteId", CLIENTE_SEMENTE);
    if (unidade.responsavel) formulario.set("responsavel", unidade.responsavel);
    if (unidade.comFoto) {
      formulario.set("imagem", new Blob([png(...unidade.cores)], { type: "image/png" }), "fachada.png");
    }
    const resposta = await fetch(`${api}/unidades`, { method: "POST", headers: cabecalho, body: formulario });
    if (!resposta.ok) {
      const erro = await json(resposta);
      throw new Error(`Falha ao criar "${unidade.nome}" (HTTP ${resposta.status}): ${erro?.mensagem ?? "sem mensagem"}`);
    }
    criadas += 1;
    console.log(`criada     ${unidade.nome}`);
  }
  console.log(`\n${criadas} unidade(s) criada(s), ${unidades.length - criadas} já existia(m).`);
}

main().catch((erro) => {
  console.error(erro.message);
  process.exit(1);
});
