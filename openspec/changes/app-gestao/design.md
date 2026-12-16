# Design

## Context

A gestão ainda não tem código. Ver `proposal.md`. Next.js com MapLibre no mapa. O catálogo CBO é o CSV de 83 códigos. O primeiro administrador `gestao` nasce por semente no serviço de autenticação (usuário `gestao`), fora da tela.

## Goals / Non-Goals

**Goals:**

- Cadastrar profissional e administrador sem cadastrar paciente.
- Derivar papel e conselho do CBO na API, não no cliente.
- Painel e campanha sem identificador de cidadão.

**Non-Goals:**

- Rota de paciente, mesmo para o papel `gestao`.
- Incluir serviço social no catálogo sem fonte do código.
- Conduta clínica.

## Decisions

1. **O cliente envia o código CBO. A API devolve papel e conselho.** Não há campo de papel no formulário do profissional.
2. **Tabela de derivação fica na API**, com os prefixos e códigos fechados na spec `profissionais`.
3. **`vigilancia` e `gestao_unidade` recebem conta e não recebem as rotas `/cadastros/*`.** O painel agregado continua disponível.
4. **Vaga de campanha decrementa no PostgreSQL.** Redis pode espelhar a leitura. Redis caído não cria vaga extra.
5. **O último `gestao` ativo é protegido na API**, não só escondido na tela.

## Risks / Trade-offs

- [Catálogo CBO desatualizado em relação ao CNES] → o CSV é a lista semeada. Trocar código é outra change, com o arquivo novo.
- [Semente do primeiro gestor perdida] → sem um `gestao` ativo ninguém cria o próximo. A semente é passo operacional, não tela.

## Open Questions

- Qual CBO oficial entra para serviço social. Não muda o formulário desta change: o papel continua ausente.
