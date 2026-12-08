## Estado atual

A spec de cadastros descreve a entrada e a ficha, e o app ainda não faz isso. `/cadastrar` vem antes do login (ESPECIFICACAO-CADASTROS.md, porta do app). Depois de entrar, a pessoa pode corrigir contato, endereço, foto e tipo sanguíneo em `/cadastro`. Inativar, com motivo, e reativar são da equipe na própria unidade. Não há card para a tela de login, para esse editar, para a pessoa cancelar a própria conta, nem para inativar no atendimento. Cadastro público, criar, buscar, editar e convite já são as #21, #18, #19 e #20.

## Direção

A pessoa entra no app do paciente e, dali, corrige o que é dela e cancela a própria conta. No atendimento, a equipe inativa e reativa o paciente da própria unidade, com motivo, sem apagar a ficha.

## Pontos

- Login no app do paciente
- Editar a própria ficha no app do paciente
- Cancelar a própria conta no app do paciente
- Inativar o paciente no atendimento

## Por quê

Sem essas tarefas, a pessoa não entra nem gere a própria ficha, e o atendimento não encerra o acesso conservando o cadastro. Pedido de edi2117, chat Cursor, 7 de dezembro de 2026.

## Critérios de aceite

- A pessoa entra no app do paciente com a própria conta e a tela mostra só a ficha dela.
- Nessa sessão ela salva contato, endereço, foto e tipo sanguíneo, e ao reabrir encontra o que salvou. Cancelar a própria conta tira o acesso e conserva a ficha.
- No atendimento, inativar um paciente da própria unidade pede motivo, tira o acesso e conserva a ficha. Reativar é da mesma unidade.

## Fora do escopo

Cadastro público (#21), criar (#18), buscar e editar no atendimento (#19), convite e senha do primeiro acesso (#20). A gestão não cadastra paciente. Vínculo de cuidador fica para outra fatia.

## Fases

| Fase | Pontos | Pronto quando | Card |
| --- | --- | --- | --- |
| 1 | Login no app do paciente | A pessoa entra com e-mail e senha, a sessão fica no Redis e a ficha devolvida é só a dela. | #25 |
| 2 | Editar a própria ficha no app do paciente | O cidadão salva contato, endereço, tipo sanguíneo e foto, e a API recusa nome, CPF, nascimento e CNS. | #26 |
| 3 | Cancelar a própria conta no app do paciente. Inativar o paciente no atendimento | O cidadão cancela a própria conta no app. O papel gestao inativa e reativa na gestão, vendo só o cadastro. O ponto nasceu no atendimento; a spec publicada em 7 dez 2026 move a inativação para a gestão. | #27 |
