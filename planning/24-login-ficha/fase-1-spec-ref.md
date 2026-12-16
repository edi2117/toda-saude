<!-- gm:spec-ref -->

Spec do épico: https://github.com/edi2117/health_promotion/issues/24#issuecomment-7497735289

Arquivo: `planning/24-login-ficha/spec.md`

## O que esta fase cobre

- `## Execution`: base `main`, branch `feat/24-login`.
- `## Requisitos & critérios de aceite`: critérios 1, 2, 3 e 11.
- `## Premissas medidas`: todas. O ambiente medido em 7 dez 2026 vale para esta fase.
- `## Technical Overview`: o parágrafo da sessão. Não o de editar nem o de cancelar.
- `## Implementation Details` / `### Sessão`: inteiro, inclusive o `GET /v1/eu/cadastro` só de leitura que o critério 1 usa para provar que a sessão devolve uma ficha. `PATCH`, foto e cancelar não entram.
- `## Migrations & compatibilidade` e `## Rollback`: a migration `001_cadastro_acesso.sql` nasce aqui, porque sem `usuario` e `paciente` não há sessão. As fases 2 e 3 usam as mesmas tabelas e não criam outra migration.
- `## Plano de testes`: `entra e vê só a própria ficha`, `senha errada e e-mail desconhecido`, `conta inativa não entra`, `cidadão sem ficha` no login, `sessão expira`.
- `## Technical Decisions`: formulário no app; sessão no Redis com cookie UUID; duração de 8 horas (`expiraEm` do serviço de autenticação) sem refresh; papel lido do campo `papel` da resposta do login; conta que não está `ativo` responde 403 antes da senha; gestão entra sem linha de paciente.

## Critérios que esta fase fecha

1. Dado um cidadão ativo, quando entra com e-mail e senha certos, a API grava a sessão no Redis, o navegador recebe só o cookie `todasaude_sessao`, e `GET /v1/eu/cadastro` devolve só a ficha dele.
2. E-mail desconhecido ou senha errada de conta ativa responde 401 com o mesmo corpo, sem sessão. Conta bloqueada, convite pendente ou paciente inativo responde 403 `conta_inativa`, sem sessão.
3. A sessão expira no `expiraEm` devolvido pelo serviço de autenticação no login (8 horas), sem refresh. Depois disso o cookie não abre a ficha.

Rota declarada nesta promoção: Completa. A fase cria migration, cookie e contrato de API.

## Fora desta fase

| Peça | Dono |
| --- | --- |
| Editar contato, endereço, tipo sanguíneo e foto | Fase 2, #26 |
| Cancelar a própria conta, listar, inativar e reativar na gestão | Fase 3, #27 |
| Cadastro público | #21 |
| Criar paciente pela equipe | #18 |
| Buscar e editar no atendimento | #19 |
| Convite e senha do primeiro acesso | #20 |
| Inativar profissional | #14 |
