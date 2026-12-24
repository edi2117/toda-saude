import type { PapelClinico } from "../sessao";

export type Oficio = "medico" | "enfermeiro" | "assistente_social";

export type Nota = { role: string; author: string; date: string; text: string };

export type PacienteDemo = {
  id: string;
  short: string;
  name: string;
  age: string;
  cns: string;
  district: string;
  blood: string;
  status: "sadio" | "monitorado";
  program: string;
  ai: string;
  copilot: Record<Oficio, string[]>;
  prescricoes: { id: string; name: string; dosage: string; until: string }[];
  recomendacoes: { id: string; cat: string; title: string; due: string; status: string }[];
  notes: Nota[];
};

export type TipoConduta = "evolucao" | "prescricao" | "recomendacao" | "programa";

export type Conduta = { tipo: TipoConduta; campo1: string; campo2: string; orientacao: string };

export type CampoConduta = { chave: "campo1" | "campo2"; rotulo: string } & (
  | { tipo: "input"; placeholder: string }
  | { tipo: "select"; opcoes: [valor: string, rotulo: string][] }
);

export type ResultadoConduta =
  | { tipo: "ok"; paciente: PacienteDemo; aviso: string }
  | { tipo: "erro"; mensagem: string };

export const OFICIOS: [Oficio, string][] = [
  ["medico", "Médico de família"],
  ["enfermeiro", "Enfermagem APS"],
  ["assistente_social", "Serviço social"],
];

export const TITULOS_COPILOTO: Record<Oficio, string> = {
  medico: "Copiloto · clínica e terapêutica",
  enfermeiro: "Copiloto · vacina, rastreio e cuidado",
  assistente_social: "Copiloto · território e determinantes",
};

/** Etiqueta da linha do tempo e autor genérico, usado quando a conta não tem nome. */
export const AUTORIA: Record<Oficio, [string, string]> = {
  medico: ["Medicina", "Equipe médica"],
  enfermeiro: ["Enfermagem", "Equipe de enfermagem"],
  assistente_social: ["Serviço Social", "Equipe social"],
};

export const ROTULO_PAPEL: Record<PapelClinico, string> = {
  medicina: "Medicina",
  enfermagem: "Enfermagem",
  odontologia: "Odontologia",
  apoio: "Apoio",
};

export const TIPOS_CONDUTA: [TipoConduta, string][] = [
  ["evolucao", "Nota de evolução"],
  ["prescricao", "Nova prescrição"],
  ["recomendacao", "Exame ou vacina"],
  ["programa", "Reclassificar programa"],
];

export const CAMPOS_CONDUTA: Record<TipoConduta, CampoConduta[]> = {
  evolucao: [
    {
      chave: "campo1",
      rotulo: "Título do atendimento",
      tipo: "input",
      placeholder: "Consulta de seguimento",
    },
  ],
  prescricao: [
    {
      chave: "campo1",
      rotulo: "Medicamento ou plano",
      tipo: "input",
      placeholder: "Losartana 50 mg",
    },
    {
      chave: "campo2",
      rotulo: "Posologia",
      tipo: "input",
      placeholder: "1 comprimido pela manhã",
    },
  ],
  recomendacao: [
    {
      chave: "campo1",
      rotulo: "Tipo",
      tipo: "select",
      opcoes: [
        ["Exame", "Exame"],
        ["Vacina", "Vacina"],
      ],
    },
    { chave: "campo2", rotulo: "Nome", tipo: "input", placeholder: "Hemoglobina glicada" },
  ],
  programa: [
    {
      chave: "campo1",
      rotulo: "Classificação",
      tipo: "select",
      opcoes: [
        ["sadio", "Sadio · promoção"],
        ["monitorado", "Monitorado · prevenção"],
      ],
    },
    { chave: "campo2", rotulo: "Linha de cuidado", tipo: "input", placeholder: "Hiperdia" },
  ],
};

export const PACIENTES_DEMO: PacienteDemo[] = [
  {
    id: "lucas",
    short: "Lucas",
    name: "Lucas Mendes Silva",
    age: "6 meses · Lactente",
    cns: "704.8821.4410.0019",
    district: "UBS Parque das Flores",
    blood: "O+",
    status: "sadio",
    program: "Promoção infantil e puericultura",
    ai: "Nenhuma comorbidade. Trilha de puericultura, calendário do primeiro ano e introdução alimentar.",
    copilot: {
      medico: [
        "Crescimento no percentil 60, sem intercorrência.",
        "Checar ferro e vitamina D na introdução alimentar.",
      ],
      enfermeiro: [
        "3ª dose de Pentavalente e VIP previstas neste mês.",
        "Conferir a caderneta e os sinais de alerta respiratório.",
      ],
      assistente_social: [
        "Família no CadÚnico, com acesso à UBS Parque das Flores.",
        "Elegível para a oficina de nutrição infantil.",
      ],
    },
    prescricoes: [
      {
        id: "p1",
        name: "Sulfato ferroso gotas",
        dosage: "1 mg/kg/dia, antes do almoço",
        until: "28/02/2027",
      },
      {
        id: "p2",
        name: "Vitamina D3 200 UI/gota",
        dosage: "2 gotas pela manhã",
        until: "28/02/2027",
      },
    ],
    recomendacoes: [
      {
        id: "r1",
        cat: "Vacina",
        title: "Pentavalente — 3ª dose",
        due: "Prevista para este mês",
        status: "Pendente",
      },
      {
        id: "r2",
        cat: "Vacina",
        title: "VIP — 3ª dose",
        due: "Prevista para este mês",
        status: "Pendente",
      },
      {
        id: "r3",
        cat: "Vacina",
        title: "BCG e hepatite B",
        due: "Aplicadas na maternidade",
        status: "Concluída",
      },
    ],
    notes: [
      {
        role: "Enfermagem",
        author: "Enf. Patrícia Lima",
        date: "18/11/2026",
        text: "Puericultura de 5 meses sem queixas. Orientada a transição alimentar aos 6 meses.",
      },
      {
        role: "Serviço Social",
        author: "AS. Ricardo Gomes",
        date: "05/11/2026",
        text: "Visita com ACS: boas condições sanitárias e vínculo familiar fortalecido.",
      },
    ],
  },
  {
    id: "mariana",
    short: "Mariana",
    name: "Mariana Costa Oliveira",
    age: "34 anos · Adulta",
    cns: "700.4192.8831.0042",
    district: "UBS Vila Nova",
    blood: "A+",
    status: "sadio",
    program: "Promoção da saúde",
    ai: "Sem patologia registrada. Rastreamentos periódicos e hábitos saudáveis liberados.",
    copilot: {
      medico: [
        "Citopatológico dentro da periodicidade.",
        "Reforçar atividade física e alimentação protetora.",
      ],
      enfermeiro: [
        "Checar reforço da dupla adulto e hepatite B.",
        "Convidar para as ações de saúde da mulher da UBS.",
      ],
      assistente_social: ["Sem vulnerabilidade socioassistencial. Multiplicadora de promoção no bairro."],
    },
    prescricoes: [
      {
        id: "p1",
        name: "Plano de nutrição preventiva",
        dosage: "2,2 L de água e 5 porções de frutas e hortaliças",
        until: "Contínuo",
      },
    ],
    recomendacoes: [
      {
        id: "r1",
        cat: "Exame",
        title: "Citopatológico",
        due: "Rastreamento periódico",
        status: "Pendente",
      },
      {
        id: "r2",
        cat: "Exame",
        title: "Perfil lipídico e glicemia",
        due: "Check-up do adulto",
        status: "Pendente",
      },
      {
        id: "r3",
        cat: "Vacina",
        title: "Dupla adulto (dT)",
        due: "Válida até 2031",
        status: "Concluída",
      },
    ],
    notes: [
      {
        role: "Medicina",
        author: "Dra. Camila Torres",
        date: "12/10/2026",
        text: "Check-up sem alterações. Mantida no programa de promoção.",
      },
    ],
  },
  {
    id: "carlos",
    short: "Carlos",
    name: "Carlos Eduardo Pereira",
    age: "52 anos · HAS e DM2",
    cns: "708.1104.5592.0087",
    district: "UBS Jardim Esperança",
    blood: "B+",
    status: "monitorado",
    program: "Prevenção e controle · Hiperdia",
    ai: "Varredura encontrou hipertensão e diabetes. A promoção pura foi bloqueada.",
    copilot: {
      medico: [
        "PA limítrofe e HbA1c em 7,1%. Avaliar ajuste e microalbuminúria.",
        "Reforçar meta metabólica e lesão de órgão-alvo.",
      ],
      enfermeiro: [
        "Adesão de 85% em 30 dias. Examinar o pé diabético.",
        "Influenza e hepatite B em dia. Checar pneumocócica.",
      ],
      assistente_social: [
        "Autônomo, com dificuldade no horário comercial. Priorizar agenda estendida.",
        "Orientar eliminação de criadouros perto de casa.",
      ],
    },
    prescricoes: [
      {
        id: "p1",
        name: "Losartana 50 mg",
        dosage: "1 comprimido de 12 em 12 horas",
        until: "15/03/2027",
      },
      {
        id: "p2",
        name: "Metformina 850 mg",
        dosage: "1 comprimido após café e jantar",
        until: "15/03/2027",
      },
    ],
    recomendacoes: [
      {
        id: "r1",
        cat: "Exame",
        title: "HbA1c e creatinina",
        due: "Controle trimestral",
        status: "Pendente",
      },
      {
        id: "r2",
        cat: "Exame",
        title: "Avaliação dos pés",
        due: "Enfermagem da UBS",
        status: "Pendente",
      },
      {
        id: "r3",
        cat: "Vacina",
        title: "Influenza sazonal",
        due: "Dose anual aplicada",
        status: "Concluída",
      },
    ],
    notes: [
      {
        role: "Medicina",
        author: "Dr. Henrique Vasconcelos",
        date: "14/11/2026",
        text: "Posologia da metformina ajustada. IA migrou o paciente para prevenção.",
      },
      {
        role: "Serviço Social",
        author: "AS. Fernanda Melo",
        date: "02/11/2026",
        text: "Encaminhado ao horário estendido do trabalhador.",
      },
    ],
  },
  {
    id: "helena",
    short: "Helena",
    name: "Helena Rodrigues dos Santos",
    age: "71 anos · Pessoa idosa",
    cns: "702.9930.1284.0063",
    district: "UBS Centro Histórico",
    blood: "AB+",
    status: "sadio",
    program: "Envelhecimento ativo",
    ai: "Funcionalidade preservada. Trilhas de autonomia, queda e imunização do idoso ativas.",
    copilot: {
      medico: [
        "AMPI com baixo risco de fragilidade.",
        "Manter rastreio visual, auditivo e densitometria.",
      ],
      enfermeiro: [
        "Aplicar escala de queda no domicílio e conferir pneumocócica.",
        "Orientar hidratação nos dias de calor.",
      ],
      assistente_social: ["Mora só, com a filha por perto. Participa das oficinas do Centro."],
    },
    prescricoes: [
      {
        id: "p1",
        name: "Cálcio + vitamina D3",
        dosage: "1 comprimido após o almoço",
        until: "30/04/2027",
      },
    ],
    recomendacoes: [
      {
        id: "r1",
        cat: "Vacina",
        title: "Pneumocócica 23-valente",
        due: "Recomendada para 60+",
        status: "Pendente",
      },
      {
        id: "r2",
        cat: "Exame",
        title: "Densitometria e perfil metabólico",
        due: "Check-up anual",
        status: "Pendente",
      },
      {
        id: "r3",
        cat: "Vacina",
        title: "Influenza e COVID bivalente",
        due: "Esquema atualizado",
        status: "Concluída",
      },
    ],
    notes: [
      {
        role: "Enfermagem",
        author: "Enf. Cláudia Nogueira",
        date: "20/11/2026",
        text: "Velocidade de marcha excelente. Orientada prevenção de quedas.",
      },
      {
        role: "Serviço Social",
        author: "AS. Ricardo Gomes",
        date: "08/11/2026",
        text: "Inserida no grupo de alongamento e memória da Praça Central.",
      },
    ],
  },
];

export function oficioInicial(papel: unknown): Oficio {
  if (papel === "enfermagem") return "enfermeiro";
  if (papel === "apoio") return "assistente_social";
  return "medico";
}

export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

export function filtrarFila(lista: PacienteDemo[], termo: string): PacienteDemo[] {
  const busca = normalizar(termo);
  if (!busca) return lista;

  const digitos = busca.replace(/\D/g, "");
  const buscaCns = /^[\d.\s]+$/.test(busca) && digitos.length >= 3;
  return lista.filter(
    ({ name, cns, district }) =>
      normalizar(`${name} ${cns} ${district}`).includes(busca) ||
      (buscaCns && cns.replace(/\D/g, "").includes(digitos)),
  );
}

/** Devolve uma cópia do paciente com a conduta aplicada; a entrada não muda. */
export function aplicarConduta(
  paciente: PacienteDemo,
  conduta: Conduta,
  oficio: Oficio,
  autor: string,
  rotuloPapel: string,
): ResultadoConduta {
  const campo1 = conduta.campo1.trim();
  const campo2 = conduta.campo2.trim();
  const orientacao = conduta.orientacao.trim();
  if (!orientacao) return { tipo: "erro", mensagem: "Descreva a conduta." };
  if (!campo1 || (conduta.tipo !== "evolucao" && !campo2)) return camposFaltando();

  const novo = structuredClone(paciente);
  const anotar = (text: string) => {
    novo.notes.unshift({
      role: AUTORIA[oficio][0],
      author: assinatura(oficio, autor.trim(), rotuloPapel.trim()),
      date: "Agora",
      text,
    });
  };

  switch (conduta.tipo) {
    case "prescricao":
      novo.prescricoes.unshift({
        id: `rx${paciente.prescricoes.length + 1}`,
        name: campo1,
        dosage: campo2,
        until: "90 dias",
      });
      anotar(`Prescrição: ${campo1} (${campo2}). ${orientacao}`);
      return {
        tipo: "ok",
        paciente: novo,
        aviso: `Prescrição registrada na demonstração. No produto, ela vai para o app de ${paciente.short}.`,
      };
    case "recomendacao":
      novo.recomendacoes.unshift({
        id: `rc${paciente.recomendacoes.length + 1}`,
        cat: campo1,
        title: campo2,
        due: "Solicitado pela equipe",
        status: "Pendente",
      });
      anotar(`${campo1}: ${campo2}. ${orientacao}`);
      return {
        tipo: "ok",
        paciente: novo,
        aviso:
          "Pendência registrada na demonstração. No produto, ela entra na carteira do paciente.",
      };
    case "programa":
      if (campo1 !== "sadio" && campo1 !== "monitorado") return camposFaltando();
      novo.status = campo1;
      novo.program = campo2;
      novo.ai =
        campo1 === "sadio"
          ? `Equipe reclassificou para promoção: ${campo2}`
          : `Equipe direcionou para prevenção: ${campo2}`;
      anotar(`Programa alterado para ${campo2}. ${orientacao}`);
      return {
        tipo: "ok",
        paciente: novo,
        aviso:
          "Reclassificação registrada na demonstração. No produto, o cartão e os totais do município mudam.",
      };
    case "evolucao":
      anotar(`${campo1}: ${orientacao}`);
      return {
        tipo: "ok",
        paciente: novo,
        aviso: "Evolução registrada na linha do tempo da demonstração.",
      };
  }
}

function camposFaltando(): ResultadoConduta {
  return { tipo: "erro", mensagem: "Preencha os campos da conduta." };
}

function assinatura(oficio: Oficio, autor: string, rotuloPapel: string): string {
  if (!autor) return AUTORIA[oficio][1];
  return rotuloPapel ? `${autor} (${rotuloPapel})` : autor;
}
