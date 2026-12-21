import { urlDaApi, type Resposta } from "./index";

export type ConvenioPaciente = {
  id: string;
  plano: string;
  numeroCarteira: string;
  titular: string | null;
  validade: string | null;
  ativo: boolean;
  atualizadoEm: string;
};

export type Paciente = {
  id: string;
  usuarioId: string | null;
  nome: string;
  nascimento: string;
  cpf: string;
  telefone: string;
  email: string;
  nomeMae: string | null;
  sexo: "feminino" | "masculino" | "outro" | null;
  tipoSanguineo: string | null;
  cns: string | null;
  cep: string | null;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  municipio: string;
  uf: string | null;
  fotoChave: string | null;
  origem: "autocadastro" | "equipe";
  situacao: "ativo" | "inativo";
  unidadeId: string | null;
  unidadeNome: string | null;
  clienteId: string;
  clienteNome: string;
  motivoInativacao: string | null;
  convenio: ConvenioPaciente | null;
  criadoEm: string;
  senhaTemporaria?: string;
};

export type SinalVitalPaciente = {
  id: string;
  pressaoSistolica: number;
  pressaoDiastolica: number;
  frequenciaCardiaca: number;
  temperatura: number;
  spo2: number;
  peso: number;
  altura: number | null;
  frequenciaRespiratoria: number | null;
  medidoEm: string;
};

export type RegistroClinicoPaciente = {
  id: string;
  tipo: "consulta" | "cirurgia" | "exame" | "emergencia";
  condicao: string | null;
  descricao: string;
  profissional: string;
  dataEvento: string;
};

export type MedicamentoPaciente = {
  id: string;
  nome: string;
  dosagem: string;
  frequencia: string;
  inicio: string;
  fim: string | null;
  prescritor: string;
};

export type AlergiaPaciente = {
  id: string;
  alergeno: string;
  reacao: string;
  severidade: "leve" | "moderada" | "grave";
};

export type HistoricoFamiliarPaciente = {
  id: string;
  parentesco: string;
  condicao: string;
  observacoes: string | null;
};

export type ProcedimentoPaciente = {
  id: string;
  nome: string;
  descricao: string;
  dataProcedimento: string;
};

export type ProntuarioPaciente = {
  paciente: Paciente;
  temDadosClinicos: boolean;
  sinaisVitais: SinalVitalPaciente[];
  registrosClinicos: RegistroClinicoPaciente[];
  medicamentos: MedicamentoPaciente[];
  alergias: AlergiaPaciente[];
  historicoFamiliar: HistoricoFamiliarPaciente[];
  procedimentos: ProcedimentoPaciente[];
};

export type CorpoPacienteCliente = {
  nome: string;
  nascimento: string;
  cpf: string;
  telefone: string;
  email: string;
  nomeMae?: string | null;
  sexo?: string | null;
  tipoSanguineo?: string | null;
  cns?: string | null;
  cep?: string | null;
  logradouro: string;
  numero: string;
  complemento?: string | null;
  bairro: string;
  municipio: string;
  uf?: string | null;
  unidadeId?: string | null;
  criarAcesso?: boolean;
};

async function pedir<T>(
  base: string,
  caminho: string,
  token: string,
  init?: { method?: string; corpo?: FormData | unknown },
): Promise<Resposta<T>> {
  const ehFormData = typeof FormData !== "undefined" && init?.corpo instanceof FormData;
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  let body: BodyInit | undefined;
  if (ehFormData) {
    body = init?.corpo as FormData;
  } else if (init?.corpo !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(init.corpo);
  }

  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(base, caminho), {
      method: init?.method ?? "GET",
      headers,
      body,
    });
  } catch {
    return {
      ok: false,
      status: 0,
      mensagem: "Não foi possível carregar os dados do paciente. Tente novamente.",
    };
  }

  let json: unknown;
  try {
    const texto = await resposta.text();
    json = texto ? (JSON.parse(texto) as unknown) : null;
  } catch {
    return {
      ok: false,
      status: resposta.status,
      mensagem: "Não foi possível carregar os dados do paciente. Tente novamente.",
    };
  }

  if (!resposta.ok) {
    const mensagem =
      json && typeof json === "object" && "mensagem" in json && typeof json.mensagem === "string"
        ? json.mensagem
        : resposta.status === 404
          ? "Paciente não encontrado."
          : "Não foi possível carregar os dados do paciente. Tente novamente.";
    return { ok: false, status: resposta.status, mensagem };
  }
  return { ok: true, status: resposta.status, corpo: json as T };
}

export function listarPacientes(
  base: string,
  token: string,
  filtro?: { q?: string; situacao?: "ativo" | "inativo" | "" },
) {
  const params = new URLSearchParams();
  if (filtro?.q?.trim()) params.set("q", filtro.q.trim());
  if (filtro?.situacao) params.set("situacao", filtro.situacao);
  const qs = params.toString();
  return pedir<Paciente[]>(base, qs ? `/pacientes?${qs}` : "/pacientes", token);
}

export function obterPaciente(base: string, token: string, id: string) {
  return pedir<Paciente>(base, `/pacientes/${encodeURIComponent(id)}`, token);
}

export function criarPaciente(
  base: string,
  token: string,
  corpo: CorpoPacienteCliente & { clienteId?: string },
) {
  return pedir<Paciente>(base, "/pacientes", token, { method: "POST", corpo });
}

export function atualizarPaciente(base: string, token: string, id: string, corpo: CorpoPacienteCliente) {
  return pedir<Paciente>(base, `/pacientes/${encodeURIComponent(id)}`, token, {
    method: "PATCH",
    corpo,
  });
}

export function alterarSituacaoPaciente(
  base: string,
  token: string,
  id: string,
  corpo: { situacao: "ativo" | "inativo"; motivo?: string | null },
) {
  return pedir<Paciente>(base, `/pacientes/${encodeURIComponent(id)}/situacao`, token, {
    method: "PATCH",
    corpo,
  });
}

export function emitirSenhaTemporariaPaciente(base: string, token: string, id: string) {
  return pedir<{ senhaTemporaria: string }>(
    base,
    `/pacientes/${encodeURIComponent(id)}/senha-temporaria`,
    token,
    { method: "POST" },
  );
}

export function enviarFotoPaciente(base: string, token: string, id: string, arquivo: Blob) {
  const formulario = new FormData();
  formulario.set("foto", arquivo);
  return pedir<Paciente>(base, `/pacientes/${encodeURIComponent(id)}/foto`, token, {
    method: "POST",
    corpo: formulario,
  });
}

export function removerFotoPaciente(base: string, token: string, id: string) {
  return pedir<Paciente>(base, `/pacientes/${encodeURIComponent(id)}/foto`, token, {
    method: "DELETE",
  });
}

export async function baixarFotoPaciente(
  base: string,
  token: string,
  id: string,
): Promise<Resposta<Blob>> {
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(base, `/pacientes/${encodeURIComponent(id)}/foto`), {
      headers: { authorization: `Bearer ${token}` },
    });
  } catch {
    return { ok: false, status: 0, mensagem: "Não foi possível carregar a foto." };
  }
  if (!resposta.ok) {
    return {
      ok: false,
      status: resposta.status,
      mensagem: resposta.status === 404 ? "Foto não encontrada." : "Não foi possível carregar a foto.",
    };
  }
  return { ok: true, status: resposta.status, corpo: await resposta.blob() };
}

export function salvarConvenioPaciente(
  base: string,
  token: string,
  id: string,
  corpo: {
    plano: string;
    numeroCarteira: string;
    titular?: string | null;
    validade?: string | null;
    ativo: boolean;
  },
) {
  return pedir<ConvenioPaciente>(base, `/pacientes/${encodeURIComponent(id)}/convenio`, token, {
    method: "PUT",
    corpo,
  });
}

export function obterProntuarioPaciente(base: string, token: string, id: string) {
  return pedir<ProntuarioPaciente>(base, `/pacientes/${encodeURIComponent(id)}/prontuario`, token);
}

export function semearProntuarioPaciente(base: string, token: string, id: string) {
  return pedir<ProntuarioPaciente>(base, `/pacientes/${encodeURIComponent(id)}/prontuario/demo`, token, {
    method: "POST",
  });
}

export function obterMeuProntuario(base: string, token: string) {
  return pedir<ProntuarioPaciente>(base, "/v1/paciente", token);
}

export function semearMeuProntuario(base: string, token: string) {
  return pedir<ProntuarioPaciente>(base, "/v1/paciente/demo", token, {
    method: "POST",
  });
}
