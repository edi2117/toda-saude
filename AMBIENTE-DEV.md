# Ambiente dev local

O ambiente dev é o único lugar onde o stack Docker sobe para teste local. Ele roda a branch `dev`, no checkout `toda-saude-municipal-ia-dev`.

## Fluxo de uma task

1. `./dev.sh task <numero> <slug>` cria um worktree `toda-saude-municipal-ia-<numero>-<slug>` e a branch `feat/<numero>-<slug>`, a partir de `origin/dev`.
2. Desenvolva e rode os testes unitários nesse worktree. Não suba o stack dele.
3. `./dev.sh pr "Título"` publica a branch e abre a PR contra `dev`.
4. Depois do merge, `./dev.sh sync` atualiza o checkout dev e recria o stack. O teste de aceite da task é feito aqui.
5. Quando `dev` estiver testada, `./dev.sh promote` abre a PR de `dev` para `main`.

Para ter dados de exemplo no ambiente dev, rode `./dev.sh seed` (ou `./dev.sh seed campanhas` / `./dev.sh seed unidades`). Ele cria 36 campanhas (3 páginas de 15) e 45 unidades de saúde (3 páginas de 20), e pode ser repetido: registros que já existem são pulados.

## Regras

- Toda PR de task abre contra `dev`. Só `dev` vai para `main`.
- Nenhum código nasce no checkout dev. `./dev.sh sync` recusa rodar se houver alteração local nele.
- O stack só sobe com `./dev.sh sync`. Os composes montam o código do diretório de onde são chamados, então subir de um worktree de task monta o código errado.
- `./dev.sh status` mostra a posição do checkout, se há alteração local e de onde cada container monta o código.

## URLs

| Serviço | URL |
| --- | --- |
| Paciente | http://localhost:3011 |
| Atendimento | http://localhost:3012 |
| Gestão | http://localhost:3013 |
| API | http://localhost:4010 |
| Autenticação | http://localhost:4020 (login dev `gestao` / `gestao`) |
| MinIO | http://localhost:9011 |

## Primeira vez

```bash
git worktree add ../toda-saude-municipal-ia-dev dev
./dev.sh sync
```
