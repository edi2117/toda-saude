<!-- gm:fase -->

Cobre a fase 3 da spec do #24 (https://github.com/edi2117/health_promotion/issues/24#issuecomment-7497735289): `POST /v1/eu/conta/cancelar`, `GET /v1/gestao/pacientes`, `POST /v1/gestao/pacientes/:id/inativar`, `POST /v1/gestao/pacientes/:id/reativar` e a tela de cadastros da gestão.

Pontos: Cancelar a própria conta no app do paciente. Inativar o paciente no atendimento — o ponto nasceu assim; a spec move a inativação e a reativação para o papel `gestao`, na gestão.

Fora desta fase:

- Login, cookie e migration — fase 1.
- Editar a própria ficha e a foto — fase 2.

Nota para a promoção: a rota se declara quando a fase 2 fechar. Não herda a rota das fases anteriores. O atendimento não entra nesta fase.
