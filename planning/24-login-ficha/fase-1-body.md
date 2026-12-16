## Objetivo

Pronto quando a pessoa entra com e-mail e senha, a sessão fica no Redis e a ficha devolvida é só a dela.

## Por quê esta fase existe

Sem a sessão, editar e cancelar não têm quem autenticar. Esta fase vem primeiro porque as outras duas leem o cookie que ela cria.

## Critérios de aceite

- Dado um cidadão ativo, quando entra com e-mail e senha certos, a API grava a sessão no Redis, o navegador recebe só o cookie `todasaude_sessao`, e `GET /v1/eu/cadastro` devolve só a ficha dele.
- E-mail desconhecido ou senha errada de conta ativa responde 401 com o mesmo corpo, sem sessão. Conta bloqueada, convite pendente ou paciente inativo responde 403 `conta_inativa`, sem sessão.
- A sessão expira com o `expires_in` do token (8 horas no serviço de autenticação), sem refresh. Depois disso o cookie não abre a ficha.

## Rota

Completa. A fase cria a migration `001`, o cookie e o contrato de `POST /v1/sessao`.

## Fora do escopo

- Editar a própria ficha, inclusive a foto — fase 2, #26.
- Cancelar a própria conta, listar, inativar e reativar na gestão — fase 3, #27.
- Cadastro público (#21), criar paciente (#18), buscar e editar no atendimento (#19), convite (#20), inativar profissional (#14).

## Spec

A spec inteira está no comentário `gm:spec` do épico: https://github.com/edi2117/health_promotion/issues/24#issuecomment-7497735289
