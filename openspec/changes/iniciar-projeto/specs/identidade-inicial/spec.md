# Spec Delta

## Purpose

Existir um administrador `gestao` antes de qualquer tela, para que profissional e administrador possam nascer.

## ADDED Requirements

### Requirement: Semente do primeiro gestor
O sistema SHALL ter um usuário `gestao` ativo criado fora das telas, no serviço de autenticação. A API MUST recusar rota de cadastro sem token válido e sem o papel exigido.

#### Scenario: Login da semente
- **WHEN** a semente entra na gestão
- **THEN** a API reconhece o papel `gestao` e aceita a rota de cadastro de profissional
