export const home = {
  kicker: "Toda Saúde · Atendimento",
  h1: "Estação de Atendimento da UBS",
  lead: "A estação da equipe na UBS e na busca ativa. O prontuário é um só. O roteiro da consulta muda com o ciclo de vida e com o papel de quem atende.",
  papeis: [
    {
      titulo: "Medicina",
      texto: "Médico ou médica de família. Desvio de parâmetro, meta de controle e manutenção de quem está em promoção.",
    },
    {
      titulo: "Enfermagem APS",
      texto: "Caderneta, rastreamento, pé diabético, queda, puericultura e pré-natal.",
    },
    {
      titulo: "Serviço social e equipe multi",
      texto: "Moradia, trabalho, CadÚnico, rede de apoio e grupos comunitários.",
    },
  ],
  entrar: "Entrar",
  abrir: "Abrir a estação",
  rodape: "Acesso só para profissionais cadastrados pela gestão do município.",
  saidaPendente:
    "Você saiu deste navegador, mas o servidor não confirmou o fim da sessão. Ela expira sozinha; se o computador é compartilhado, feche o navegador.",
};

export const entrar = {
  kicker: "Acesso da equipe",
  h1: "Entrar",
  login: "E-mail",
  loginDica: "Use o e-mail do seu cadastro.",
  senha: "Senha",
  botao: "Entrar",
  enviando: "Entrando…",
  esqueci: "Esqueceu a senha? A recuperação ainda não está disponível nesta versão. Avise quem opera o sistema.",
  erroCredencial: "Login ou senha não conferem.",
  erroPerfil: "Esta entrada é só para profissionais ativos da equipe.",
  erroInativa: "Esta conta está inativa.",
  sessaoTerminou: "Sua sessão terminou. Entre de novo.",
  erroServico: "Serviço de login indisponível. Tente novamente.",
  saidaPendente: home.saidaPendente,
};

export const primeiraSenha = {
  encerrada: "Não é possível trocar a senha desta conta. Entre de novo.",
  kicker: "Primeiro acesso",
  h1: "Crie sua senha",
  lead: "Defina uma senha nova de 8 a 128 caracteres, diferente da temporária.",
  nova: "Senha nova",
  confirmar: "Confirmar senha nova",
  botao: "Guardar senha",
  enviando: "Guardando…",
  tamanho: "A senha nova precisa ter de 8 a 128 caracteres.",
  diferentes: "As senhas não conferem.",
  naoSalvou: "Não foi possível salvar agora. Tente de novo em instantes.",
  incerto:
    "Não foi possível confirmar a troca. Tente entrar com a senha nova; se não funcionar, entre com a temporária.",
  concluido: "Senha atualizada. Entre de novo com ela.",
  voltar: "Voltar ao login",
};

export const estacao = {
  demoTitulo: "Modo demonstração clínica",
  demoTexto:
    "Pacientes fictícios do protótipo. As condutas ficam só nesta tela, não vão para o prontuário nem para o app do paciente e somem ao recarregar. O prontuário real ainda não está disponível nesta versão.",
  syncTitulo: "Sincronização com o app do paciente",
  syncTexto: (nome: string) =>
    `No produto, receita, exame e reclassificação aparecem na hora no app de ${nome}. Nesta demonstração, nada sai desta tela.`,
  sair: "Sair",
  erroSessao: "Não foi possível confirmar a sua sessão.",
  tentar: "Tentar novamente",
  carregando: "Confirmando a sua sessão…",
  saindo: "Saindo… encerrando a sua sessão no servidor.",
  reconsultaFalhou:
    "Não conseguimos reconfirmar a sua sessão agora. A demonstração continua aberta; tentamos de novo quando você voltar a esta aba.",
  condutaRessalva:
    "Nesta demonstração, todos os ofícios veem os quatro tipos de conduta, e a prescrição sai com validade fixa de 90 dias. No produto, a prescrição segue o conselho e o protocolo.",
  oficioAviso: (oficio: string) =>
    `Sua profissão ainda não tem roteiro próprio nesta demonstração. A estação abriu no de ${oficio}.`,
};
