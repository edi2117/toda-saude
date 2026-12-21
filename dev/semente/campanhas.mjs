#!/usr/bin/env node
// Semente de campanhas para o ambiente dev local. Pode rodar quantas vezes quiser:
// campanha com título que já existe é pulada.
//
//   node dev/semente/campanhas.mjs
//
// Variáveis: API_URL (http://localhost:4010), AUTENTICACAO_URL (http://localhost:4020),
// SEMENTE_LOGIN e SEMENTE_SENHA (gestao / gestao, a conta que a semente do serviço de autenticação cria).
import { deflateSync } from "node:zlib";

const api = (process.env.API_URL ?? "http://localhost:4010").replace(/\/$/, "");
const autenticacao = (process.env.AUTENTICACAO_URL ?? "http://localhost:4020").replace(/\/$/, "");
const login = process.env.SEMENTE_LOGIN ?? "gestao";
const senha = process.env.SEMENTE_SENHA ?? "gestao";
const CLIENTE_SEMENTE = "95c1e000-0000-4000-8000-000000000095";

function iso(deslocamentoEmDias) {
  const dia = new Date();
  dia.setDate(dia.getDate() + deslocamentoEmDias);
  const mes = String(dia.getMonth() + 1).padStart(2, "0");
  const numero = String(dia.getDate()).padStart(2, "0");
  return `${dia.getFullYear()}-${mes}-${numero}`;
}

// PNG de faixas diagonais em duas cores, sem dependência externa.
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

function png(corA, corB, largura = 480, altura = 270) {
  const linhas = Buffer.alloc((largura * 3 + 1) * altura);
  for (let y = 0; y < altura; y++) {
    const inicio = y * (largura * 3 + 1);
    for (let x = 0; x < largura; x++) {
      const cor = Math.floor((x + y) / 40) % 2 === 0 ? corA : corB;
      linhas.set(cor, inicio + 1 + x * 3);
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

// Datas relativas a hoje, para sempre haver campanhas em andamento, agendadas e encerradas.
const campanhas = [
  {
    titulo: "Vacinação contra a gripe",
    subtitulo: "Idosos, gestantes e crianças até 6 anos",
    descricao: "Dose única nas unidades básicas de saúde, de segunda a sexta, das 8h às 17h.",
    inicio: iso(-20),
    fim: iso(25),
    exibirNaWeb: true,
    cores: [[30, 136, 229], [187, 222, 251]],
  },
  {
    titulo: "Dia D contra a dengue",
    subtitulo: "Mutirão de limpeza e eliminação de focos",
    descricao: "Agentes de saúde visitam os bairros. Recolha tampas, pneus e vasos com água parada.",
    inicio: iso(-2),
    fim: iso(5),
    exibirNaWeb: true,
    cores: [[67, 160, 71], [200, 230, 201]],
  },
  {
    titulo: "Saúde bucal na escola",
    subtitulo: "Escovação supervisionada e avaliação odontológica",
    descricao: "Equipes de saúde bucal visitam as escolas municipais com o calendário da secretaria.",
    inicio: iso(-45),
    fim: iso(60),
    exibirNaWeb: false,
    cores: [[0, 172, 193], [178, 235, 242]],
  },
  {
    titulo: "Novembro Azul",
    subtitulo: "Cuidado com a saúde do homem",
    descricao: "Consulta, exame de PSA e orientação para homens a partir de 50 anos.",
    inicio: iso(40),
    fim: iso(70),
    exibirNaWeb: true,
    cores: [[25, 118, 210], [144, 202, 249]],
  },
  {
    titulo: "Multivacinação infantil",
    subtitulo: "Atualização da caderneta de vacinação",
    descricao: "Leve a caderneta de crianças e adolescentes até 15 anos a qualquer unidade de saúde.",
    inicio: iso(10),
    fim: iso(40),
    exibirNaWeb: true,
    cores: [[251, 140, 0], [255, 224, 178]],
  },
  {
    titulo: "Outubro Rosa",
    subtitulo: "Prevenção do câncer de mama",
    descricao: "Mamografia gratuita para mulheres de 50 a 69 anos, com agendamento na unidade.",
    inicio: iso(-80),
    fim: iso(-50),
    exibirNaWeb: true,
    cores: [[216, 27, 96], [248, 187, 208]],
  },
  {
    titulo: "Semana de combate ao tabagismo",
    subtitulo: "Grupo de apoio para quem quer parar de fumar",
    descricao: "Rodas de conversa, avaliação clínica e acompanhamento com a equipe multiprofissional.",
    inicio: iso(-120),
    fim: iso(-100),
    exibirNaWeb: false,
    cores: [[96, 125, 139], [207, 216, 220]],
  },
  {
    titulo: "Campanha de doação de sangue",
    subtitulo: "Hemocentro itinerante nos bairros",
    descricao: "Doadores de 16 a 69 anos, com documento com foto. Jejum não é necessário.",
    inicio: iso(3),
    fim: iso(18),
    exibirNaWeb: true,
    cores: [[198, 40, 40], [255, 205, 210]],
  },
  {
    titulo: "Atividade física na praça",
    subtitulo: "Aulas gratuitas com educadores físicos",
    descricao: "Caminhada orientada, alongamento e ginástica funcional, três vezes por semana.",
    inicio: iso(-10),
    fim: iso(80),
    exibirNaWeb: true,
    cores: [[123, 31, 162], [225, 190, 231]],
  },
  {
    titulo: "Cuidado com a hipertensão e o diabetes",
    subtitulo: "Aferição de pressão e glicemia sem fila",
    descricao: "Pontos de aferição nas unidades e nas praças. Traga a lista dos seus medicamentos.",
    inicio: iso(-5),
    fim: iso(30),
    exibirNaWeb: true,
    cores: [[0, 121, 107], [178, 223, 219]],
  },
  {
    titulo: "Teste rápido de IST",
    subtitulo: "HIV, sífilis e hepatites B e C",
    descricao: "Resultado em 30 minutos, sem agendamento, com sigilo e aconselhamento.",
    inicio: iso(20),
    fim: iso(50),
    exibirNaWeb: false,
    cores: [[84, 110, 122], [176, 190, 197]],
  },
  {
    titulo: "Verão sem queimaduras de sol",
    subtitulo: "Orientação sobre exposição solar e protetor",
    descricao: "Distribuição de protetor solar e orientação nas unidades e escolas.",
    inicio: iso(-200),
    fim: iso(-150),
    exibirNaWeb: false,
    cores: [[255, 179, 0], [255, 236, 179]],
  },
];

// Campanhas extras só para exercitar a paginação (a lista mostra 15 por página): com as 12 acima
// somam 36, ou seja, 3 páginas. Datas escalonadas a partir de hoje, geradas de forma determinística.
const PALETAS = [
  [[30, 136, 229], [187, 222, 251]],
  [[67, 160, 71], [200, 230, 201]],
  [[251, 140, 0], [255, 224, 178]],
  [[216, 27, 96], [248, 187, 208]],
  [[123, 31, 162], [225, 190, 231]],
  [[0, 172, 193], [178, 235, 242]],
  [[198, 40, 40], [255, 205, 210]],
  [[84, 110, 122], [176, 190, 197]],
];

const EXTRAS = [
  ["Saúde da mulher: pré-natal em dia", "Primeira consulta até a 12ª semana"],
  ["Puericultura: consulta do bebê", "Peso, altura e desenvolvimento"],
  ["Mamografia: rastreamento", "Mulheres de 50 a 69 anos"],
  ["Citologia: exame preventivo", "Mulheres de 25 a 64 anos"],
  ["Saúde mental: acolhimento", "Escuta qualificada nas unidades"],
  ["Cuidado com a pessoa idosa", "Avaliação multidimensional"],
  ["Combate à obesidade infantil", "Orientação alimentar nas escolas"],
  ["Vacinação contra o HPV", "Meninas e meninos de 9 a 14 anos"],
  ["Vacinação contra a covid-19", "Reforço para grupos prioritários"],
  ["Prevenção de acidentes domésticos", "Orientação para famílias com crianças"],
  ["Hanseníase: busca ativa", "Exame de contatos e orientação"],
  ["Tuberculose: tratamento supervisionado", "Acompanhamento diário"],
  ["Saúde do trabalhador", "Exames e orientação nas empresas"],
  ["Planejamento familiar", "Métodos contraceptivos e orientação"],
  ["Aleitamento materno", "Apoio e orientação às gestantes"],
  ["Saúde do adolescente", "Rodas de conversa nas escolas"],
  ["Prevenção do câncer de pele", "Avaliação de lesões suspeitas"],
  ["Doação de órgãos", "Informação e esclarecimento"],
  ["Qualidade da água", "Orientação sobre filtragem e cloração"],
  ["Cuidado com a asma", "Controle e uso correto da bombinha"],
  ["Saúde ocular na escola", "Triagem de acuidade visual"],
  ["Prevenção da dengue no verão", "Vistoria de quintais e terrenos"],
  ["Cuidado com a coluna", "Orientação postural e exercícios"],
  ["Alimentação saudável", "Hortas comunitárias e oficinas"],
].map(([titulo, subtitulo], i) => {
  const comeco = -150 + i * 11;
  return {
    titulo,
    subtitulo,
    descricao: `${subtitulo}. Procure a unidade de saúde mais próxima ou fale com o agente comunitário.`,
    inicio: iso(comeco),
    fim: iso(comeco + 20 + (i % 5) * 9),
    exibirNaWeb: i % 3 !== 0,
    cores: PALETAS[i % PALETAS.length],
  };
});
campanhas.push(...EXTRAS);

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

  const lista = await fetch(`${api}/campanhas`, { headers: cabecalho }).catch(() => null);
  if (!lista?.ok) throw new Error(`Não consegui listar campanhas em ${api} (HTTP ${lista?.status ?? "sem resposta"}).`);
  const existentes = new Set((await json(lista)).map((campanha) => campanha.titulo));

  let criadas = 0;
  for (const campanha of campanhas) {
    if (existentes.has(campanha.titulo)) {
      console.log(`já existe  ${campanha.titulo}`);
      continue;
    }
    const formulario = new FormData();
    formulario.set("titulo", campanha.titulo);
    formulario.set("subtitulo", campanha.subtitulo);
    formulario.set("descricao", campanha.descricao);
    formulario.set("inicio", campanha.inicio);
    formulario.set("fim", campanha.fim);
    formulario.set("exibirNaWeb", String(campanha.exibirNaWeb));
    formulario.set("clienteId", CLIENTE_SEMENTE);
    formulario.set("imagem", new Blob([png(...campanha.cores)], { type: "image/png" }), "folder.png");
    const resposta = await fetch(`${api}/campanhas`, { method: "POST", headers: cabecalho, body: formulario });
    if (!resposta.ok) {
      const erro = await json(resposta);
      throw new Error(`Falha ao criar "${campanha.titulo}" (HTTP ${resposta.status}): ${erro?.mensagem ?? "sem mensagem"}`);
    }
    criadas += 1;
    console.log(`criada     ${campanha.titulo}`);
  }
  console.log(`\n${criadas} criada(s), ${campanhas.length - criadas} já existia(m).`);
}

main().catch((erro) => {
  console.error(erro.message);
  process.exit(1);
});
