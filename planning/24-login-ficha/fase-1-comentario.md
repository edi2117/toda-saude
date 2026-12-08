<!-- gm:fase -->

Cobre a fase 1 da spec do #24 (https://github.com/edi2117/health_promotion/issues/24#issuecomment-7497735289): `POST /v1/sessao`, `DELETE /v1/sessao`, cookie `todasaude_sessao`, Redis, migration `001_cadastro_acesso.sql` e as telas de login do paciente e da gestão.

Ponto: Login no app do paciente. O login da gestão entra aqui porque é o mesmo `POST /v1/sessao`.

Fora desta fase:

- Editar a própria ficha e a foto — fase 2.
- Cancelar a própria conta, listar, inativar e reativar na gestão — fase 3.

Nota para a promoção: a rota não herda. Esta fase mexe em contrato da API, sessão e migration.
