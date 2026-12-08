export type Controle = {
  rotulo: string;
  valor: string | null;
  trava: "Médica";
};

export type Inicio = {
  rotuloProfissional: "Profissional que atende";
  profissional: string | null;
  nome: string | null;
  idade: string | null;
  fase: string | null;
  programa: string | null;
  tipoSanguineo: string | null;
  selo: string | null;
  explicacao: string | null;
  afericoes: { rotulo: string; valor: string | null }[];
  atividades: { nome: string; duracao: string; data: string }[];
  qualidadeDeVida: string | null;
  controle: Controle[];
  historicoFamiliar: string;
};

export function inicioVazio(): Inicio {
  return {
    rotuloProfissional: "Profissional que atende",
    profissional: null,
    nome: null,
    idade: null,
    fase: null,
    programa: null,
    tipoSanguineo: null,
    selo: null,
    explicacao: null,
    afericoes: [],
    atividades: [],
    qualidadeDeVida: null,
    controle: [
      { rotulo: "Pressão", valor: null, trava: "Médica" },
      { rotulo: "Alergia", valor: null, trava: "Médica" },
      { rotulo: "Doenças crônicas", valor: null, trava: "Médica" },
    ],
    historicoFamiliar: "",
  };
}

export function frasesDoInicio(inicio: Inicio): string[] {
  const frases = [
    inicio.rotuloProfissional,
    inicio.profissional ?? "Ainda não há profissional",
    inicio.nome ?? "Ainda não há ficha",
    "Abrir cadastro",
    "Tipo sanguíneo",
    inicio.tipoSanguineo ?? "Ainda não há registro.",
    inicio.explicacao ?? "Ainda não há linha de cuidado.",
    "Última aferição",
    ...(inicio.afericoes.length === 0
      ? ["Ainda não há aferição."]
      : inicio.afericoes.flatMap((item) => [item.rotulo, item.valor ?? "Ainda não há registro."])),
    "Atividades",
    ...(inicio.atividades.length === 0
      ? ["Ainda não há atividade."]
      : inicio.atividades.flatMap((item) => [item.nome, `${item.duracao} · ${item.data}`])),
    "Qualidade de vida",
    inicio.qualidadeDeVida ?? "Sem nota",
    "Dados de controle",
    ...inicio.controle.flatMap((item) => [item.trava, item.rotulo, item.valor ?? "Ainda não há registro."]),
    "Histórico familiar",
    "Você pode atualizar",
  ];
  return frases;
}
