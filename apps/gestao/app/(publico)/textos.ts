export const marca = {
  nome: "Gestão de Saúde",
  subtitulo: "Empresa, município, condomínio ou bairro",
};

export const nav = [
  { rotulo: "Home", href: "/" },
  { rotulo: "Quem somos", href: "/quem-somos" },
  { rotulo: "Contato", href: "/contato" },
  { rotulo: "Entrar", href: "/entrar" },
  { rotulo: "Cadastrar", href: "/cadastrar" },
] as const;

export const rodape = {
  esquerda: "Gestão de Saúde",
  direita: "Para a empresa, o município, o condomínio ou o bairro",
};

export const home = {
  kicker: "Gestão de Saúde",
  h1: "A saúde do seu grupo, no mesmo dia em que a equipe age.",
  lead: "Gestão de Saúde é para a sua empresa ou o seu município, o seu condomínio ou o seu bairro. Mostra onde agir, qual campanha publicar e quem precisa de cuidado.",
  pedirAcesso: "Pedir acesso",
  lerProjeto: "Ler o que o projeto faz",
  places: [
    { titulo: "Sua empresa", texto: "Equipe, unidade e campanha de cuidado para quem trabalha com você." },
    { titulo: "Seu município", texto: "Distrito, equipe da atenção primária e vigilância do território." },
    { titulo: "Seu condomínio", texto: "Moradores, blocos e ações de saúde no lugar onde as pessoas vivem." },
    { titulo: "Seu bairro", texto: "Vizinhança, microárea e campanha que chega em quem mora perto." },
  ],
  cards: [
    {
      titulo: "Mapa do grupo",
      texto: "Empresa, município, condomínio ou bairro, sem nome de pessoa. Onde o cuidado está forte e onde precisa de gente.",
    },
    {
      titulo: "Indicadores do dia",
      texto: "Promoção, prevenção e alertas do grupo, atualizados quando a equipe registra.",
    },
    {
      titulo: "Campanha que chega",
      texto: "Quem administra publica o evento. O convite chega na hora para as pessoas do grupo, e a vaga baixa a cada inscrição.",
    },
  ],
  band: [
    {
      titulo: "Uma base, três portas",
      texto: "A pessoa, a equipe de cuidado e a gestão leem o mesmo registro. O que a equipe grava não espera a noite para aparecer.",
    },
    {
      titulo: "Para quem decide",
      texto: "Quem administra a empresa, o município, o condomínio ou o bairro. O dado individual chega agregado.",
    },
    {
      titulo: "Ainda sem conta",
      texto: "Home, cadastro e quem somos existem para quem está conhecendo o projeto. O painel abre depois do acesso.",
    },
  ],
};

export const quemSomos = {
  kicker: "Quem somos",
  h1: "Gestão de Saúde",
  paragrafos: [
    "Organiza a promoção da saúde de um grupo definido. O grupo pode ser a sua empresa ou o seu município, o seu condomínio ou o seu bairro. Liga o cuidado de cada pessoa ao trabalho da equipe e aos painéis de quem administra.",
    "A pessoa continua no centro. Quem está em promoção pode passar para prevenção e controle quando surge uma condição crônica. Essa mudança reescreve o cartão, os alertas da equipe e os totais do grupo.",
  ],
  ondeCabe: "Onde o projeto cabe",
  places: [
    { titulo: "Empresa", texto: "Cuidado de quem trabalha, por unidade." },
    { titulo: "Município", texto: "Território, equipe e vigilância." },
    { titulo: "Condomínio", texto: "Moradores e ações no prédio." },
    { titulo: "Bairro", texto: "Vizinhança e campanha local." },
  ],
  tresPortas: "As três portas",
  portas: [
    { titulo: "Pessoa", texto: "Cartão de saúde, consultas, dose do dia, vacinas e campanhas. Quem usa é a pessoa e a família." },
    { titulo: "Equipe de cuidado", texto: "Evolução, receita, exame e busca ativa. O que é salvo aparece na hora para a pessoa." },
    { titulo: "Gestão de Saúde", texto: "Mapa, indicadores e campanhas para quem administra o grupo. Sem identificação pessoal." },
  ],
  contrato: "O contrato com o grupo",
  contratoTexto: [
    "Consentimento da pessoa, acesso por papel e painéis sem nome. A linguagem é clara, e criança e pessoa idosa podem ter um cuidador vinculado.",
    "Público: pessoas e famílias, equipes de cuidado, e quem administra uma empresa, um município, um condomínio ou um bairro.",
  ],
  pedirAcesso: "Pedir acesso",
  voltar: "Voltar à home",
};

export const entrar = {
  kicker: "Acesso da Gestão",
  h1: "Entrar",
  lead: "Use o login e a senha de quem administra a empresa, o município, o condomínio ou o bairro.",
  temSenha: true,
  login: "Login",
  senha: "Senha",
  botao: "Entrar",
  erro: "Login ou senha não conferem.",
  esqueci: "Esqueceu a senha? Peça a redefinição a quem opera o sistema.",
  destino: "/administracao",
  hint: "Ainda não tem acesso?",
  link: "Cadastre o seu grupo",
  href: "/cadastrar",
};

export const cadastro = {
  kicker: "Futuro cliente",
  h1: "Cadastrar o seu grupo",
  lead: "Este cadastro é de quem ainda não usa o sistema. Vale para a empresa, o município, o condomínio ou o bairro. O cadastro da equipe de cuidado continua dentro da gestão.",
  avisoPedido: "Este pedido não é enviado e não cria acesso.",
  tipos: ["Empresa", "Município", "Condomínio", "Bairro"],
  escolha: "Escolha",
  temSenha: false,
  campos: ["tipo", "nome do grupo", "responsável", "cargo", "e-mail"],
  rotulos: [
    "Para quem é",
    "Nome da empresa, do município, do condomínio ou do bairro",
    "Nome de quem responde",
    "Cargo",
    "E-mail",
  ],
  botao: "Pedir acesso",
  aposEnvio: "O pedido não entra neste site. O acesso não abre agora.",
  hint: "Quer ler o projeto?",
  link: "Quem somos",
  href: "/quem-somos",
};

export const contato = {
  kicker: "Contato",
  h1: "Fale com a Gestão de Saúde",
  lead: "Empresa, município, condomínio ou bairro. Esta mensagem não cria acesso e não é enviada.",
  rotulos: ["Nome", "E-mail", "Mensagem"],
  botao: "Enviar",
  aposEnvio: "Nada foi enviado. Este site ainda não guarda mensagem.",
};
