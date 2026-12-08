# Contratos de autenticação e papéis — Spec

## References

- Card: [#30](https://github.com/edi2117/health_promotion/issues/30) — repo `edi2117/health_promotion`

## Execution

- Repo: `edi2117/health_promotion` (working dir `toda-saude-municipal-ia/`)
- Base branch: `main`. O repositório não tem `dev` (`git branch -a` em 8 dez 2026: `main`, `feat/12-criar-profissional-cbo`, `feat/24-login` e os mesmos no `origin`).
- Feature branch: `feat/30-contratos-autenticacao`

## Requisitos & critérios de aceite

1. Dado um objeto `{ papel }` cujo valor é um dos oito nomes já semeados no realm, quando o esquema compartilhado o lê, então o resultado é exatamente `{ papel: <esse nome> }`. Os oito, nesta ordem, são `cidadao`, `medicina`, `enfermagem`, `odontologia`, `apoio`, `gestao`, `vigilancia`, `gestao_unidade`.
2. Dado um objeto sem `papel`, com `papel` nulo, ou com `papel` fora desses oito (incluindo `"admin"` e `" gestao"`), quando o esquema o lê, então a leitura falha. Sem `papel` ou com tipo inválido, a mensagem é `Preencha Papel.` Com nome desconhecido, a mensagem é `Papel inválido.` Campo extra é descartado: `{ papel: "gestao", sub: "x" }` resulta em `{ papel: "gestao" }`.
3. Dado o pacote de contratos, o carregador da API, o api-client e os três apps, quando cada um lê o conjunto de papéis, então os seis veem os mesmos oito nomes, na mesma ordem. A lista escrita uma vez é a de `PAPEIS`. O realm continua sendo a semente do Keycloak; o teste quebra se os nomes dele divergirem de `PAPEIS`.

## Premissas medidas

- `git branch -a` em 8 dez 2026 não lista `dev`. A base é `main`.
- `packages/contracts/src/index.ts` exporta `servicosCompartilhados` e `corpoProfissional`. Não existe `packages/contracts/src/auth.ts`.
- `packages/contracts/package.json` depende de `zod` `^3.25.76`. Nesta sessão, `z.object({ papel: z.enum(...) })` com o `errorMap` desta spec produziu `Preencha Papel.` para `{}` e `{ papel: null }`, `Papel inválido.` para `{ papel: "admin" }` e para `{ papel: " gestao" }`, e `{ papel: "gestao" }` para `{ papel: "gestao", sub: "x" }`.
- `dev/keycloak/realm/todasaude-realm.json:8-17` semeia, nesta ordem, os oito nomes do critério 1. O usuário semente (`:19-31`) tem só `realmRoles: ["gestao"]`. O arquivo não declara outro papel.
- `services/api/src/identidade/dominio/portas.ts:1-6` guarda `realmRoles?: string[]`. `services/api/src/identidade/aplicacao/sessao.ts:98-118` devolve essa lista sem filtrar, e `:23` compara com a string `"gestao"`. Esta spec não muda esse fluxo.
- `services/api/test/profissionais.test.ts:97-99` mostra que `corpoProfissional` descarta `papel` enviado pelo cliente. `packages/contracts/src/profissional.ts:44-70` não tem campo `papel`. O papel clínico gravado na ficha não é este conjunto.
- `services/api/test/profissionais.test.ts:139` escreve os seis nomes `medicina`, `enfermagem`, `odontologia`, `apoio`, `vigilancia`, `gestao_unidade`. Não inclui `cidadao` nem `gestao`.
- `apps/paciente/package.json` e `apps/atendimento/package.json` não dependem de `@todasaude/contracts`. `apps/gestao/package.json` depende de `@todasaude/api-client` e não de contracts. `packages/api-client/src/index.ts` não reexporta papel. `services/api/package.json` não depende de contracts; o teste de profissional importa `../../../packages/contracts/src/index.ts`.
- `apps/paciente/app/page.tsx`, `apps/atendimento/app/page.tsx` e `apps/gestao/app/page.tsx` são as páginas atuais. Nenhuma importa esquema de papel.
- `pnpm-workspace.yaml` inclui `apps/*`, `services/*` e `packages/*`. `workspace:*` resolve nos quatro pacotes que passam a depender de contracts.

## Technical Overview

Um esquema Zod, no pacote que já guarda `corpoProfissional`, passa a ser a única lista de papéis de sessão que o código lê. O objeto tem um campo, `papel`. A API continua resolvendo o token como hoje: reduzir `realm_access.roles` a um papel fica na spec de login já publicada. O papel clínico derivado do CBO continua fora deste esquema.

## Implementation Details

### Esquema

Criar `packages/contracts/src/auth.ts`:

```ts
import { z } from "zod";

export const PAPEIS = [
  "cidadao",
  "medicina",
  "enfermagem",
  "odontologia",
  "apoio",
  "gestao",
  "vigilancia",
  "gestao_unidade",
] as const;

const papel = z.enum(PAPEIS, {
  errorMap: (issue) =>
    issue.code === "invalid_type"
      ? { message: "Preencha Papel." }
      : { message: "Papel inválido." },
});

export const quemEntrou = z.object({ papel });
export type Papel = (typeof PAPEIS)[number];
export type QuemEntrou = z.infer<typeof quemEntrou>;
```

Sem `.strict()` e sem `trim`, no mesmo estilo de `corpoProfissional`. `packages/contracts/src/index.ts` acrescenta exatamente:

```ts
export { quemEntrou, PAPEIS } from "./auth.ts";
export type { Papel, QuemEntrou } from "./auth.ts";
```

O enum `papel` não é exportado.

### Quem lê

- `packages/api-client/package.json` ganha `"@todasaude/contracts": "workspace:*"`. `packages/api-client/src/index.ts` reexporta `quemEntrou`, `PAPEIS` e os dois tipos, a partir de `@todasaude/contracts`. Não redeclara os oito nomes.
- Cada app (`paciente`, `atendimento`, `gestao`) ganha a mesma dependência e o arquivo `lib/papel.ts`, com `export { quemEntrou, PAPEIS } from "@todasaude/contracts"`. As três `app/page.tsx` não mudam de texto.
- `services/api/src/identidade/papel.ts` expõe `carregarQuemEntrou(diretorio)`, no molde de `carregarCorpoProfissional` (`services/api/src/profissionais/aplicacao/criar.ts:38-48`): o mesmo `import()` por `pathToFileURL`, resolvendo `../../../../packages/contracts/src/auth.ts` a partir de `services/api/src/identidade`, e devolve `{ quemEntrou, PAPEIS }`. Não é `import` estático: o `nest` emite `dist/` e o contracts continua em TypeScript. Nenhum controller passa a chamá-lo. `sessao.ts` e `portas.ts` ficam como estão.
- Em `services/api/test/profissionais.test.ts:139`, o array literal vira `PAPEIS.filter((papel) => papel !== "gestao" && papel !== "cidadao")`. O laço continua nos mesmos seis nomes, na mesma ordem. O teste também faz `assert.deepEqual` desse filtro contra esses seis nomes.

## File Change Summary

- `packages/contracts/src/auth.ts` — cria `PAPEIS` e `quemEntrou`.
- `packages/contracts/src/index.ts` — exporta o esquema, a lista e os tipos.
- `packages/api-client/package.json` — depende de `@todasaude/contracts`.
- `packages/api-client/src/index.ts` — reexporta o esquema, sem copiar os nomes.
- `apps/paciente/package.json`, `apps/atendimento/package.json`, `apps/gestao/package.json` — dependem de `@todasaude/contracts`.
- `apps/paciente/lib/papel.ts`, `apps/atendimento/lib/papel.ts`, `apps/gestao/lib/papel.ts` — reexportam `quemEntrou` e `PAPEIS`.
- `services/api/src/identidade/papel.ts` — carrega o arquivo do esquema.
- `services/api/test/auth.test.ts` — prova os três critérios.
- `services/api/test/profissionais.test.ts` — o laço dos seis deixa de escrever a lista.
- `pnpm-lock.yaml` — registra as dependências novas.

## Migrations & compatibilidade

N/A — não há tabela, coluna nem dado gravado. O objeto descarta campo extra, então um corpo que já traga `sub` junto de `papel` continua válido.

## Rollback

N/A para dado de produção — não há dado novo. Reverter o commit devolve o pacote ao export antigo e apaga os reexports. O login e a guarda de `gestao` não passam a depender deste arquivo.

## Verificação pós-deploy

N/A — não toca faturamento nem dado persistido. A prova é a suíte local abaixo.

## Plano de testes

`services/api/test/auth.test.ts`, com `node --experimental-strip-types --test`, a partir da raiz do repo:

- `aceita os oito papéis` — critério 1. Cada nome de `PAPEIS` em `{ papel }` devolve só esse par.
- `recusa papel ausente ou desconhecido` — critério 2. `{}` e `{ papel: null }` falham com `Preencha Papel.` `{ papel: "admin" }` e `{ papel: " gestao" }` falham com `Papel inválido.` `{ papel: "gestao", sub: "x" }` devolve `{ papel: "gestao" }`.
- `a mesma lista nos seis leitores` — critério 3. Importa por caminho relativo, como `profissionais.test.ts`, e só depois de `pnpm install`. Compara `PAPEIS`, o retorno de `carregarQuemEntrou` chamado com `services/api/src/identidade`, `packages/api-client/src/index.ts` e os três `apps/*/lib/papel.ts`. Os seis são o mesmo array, na mesma ordem. Os nomes em `dev/keycloak/realm/todasaude-realm.json` (`roles.realm[].name`) são iguais a `PAPEIS`.

`services/api/test/profissionais.test.ts` continua verde: os seis nomes seguem recebendo 403, e `cidadao` não entra nesse laço.

`tsc --noEmit` em `apps/paciente`, `apps/atendimento` e `apps/gestao`, para os três `lib/papel.ts` compilarem contra o pacote.

## Technical Decisions

- Profundidade completa, em 8 dez 2026. O card já tinha rota completa, e o código confirma contrato novo em mais de um lugar: a API tem `realmRoles?: string[]` e os apps não importam papel nenhum.
- A lista crua do token fica de fora, em 8 dez 2026. Este card publica o objeto e o conjunto. Ignorar nome fora dos oito, ou reprovar o token inteiro, continua na spec de login. `sessao.ts` não muda.
- O objeto tem só `papel`, em 8 dez 2026. `sub`, e-mail e nome continuam na resolução do token. O login que devolve só o papel cabe neste objeto.
- O papel da ficha, derivado do CBO, não usa `PAPEIS`. Os nomes coincidem em parte e são conjuntos diferentes.

## Coding Standards

Seguir `corpoProfissional`: Zod 3, mensagem em português, sem esquema além dos dois exports. Não criar papel, não alterar o realm, não filtrar `realmRoles` e não mudar o texto das três páginas.
