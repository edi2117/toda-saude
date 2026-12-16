# Listar campanhas com busca, paginação, miniatura e pré-visualização — Spec

## References
- Card: [#61](https://github.com/edi2117/toda-saude/issues/61) — repo `edi2117/toda-saude`
- PRD: não há
- Depende de: [#44](https://github.com/edi2117/toda-saude/issues/44) (fechada: cadastro e lista simples)
- Vizinhas que esta spec não toca: [#50](https://github.com/edi2117/toda-saude/issues/50) (reencodar imagens), [#48](https://github.com/edi2117/toda-saude/issues/48) (usuário de serviço do MinIO), [#49](https://github.com/edi2117/toda-saude/issues/49) (varrer órfãos)

## Execution
- Repo: `edi2117/toda-saude` (working dir `toda-saude-municipal-ia/` no workspace)
- Base branch: `dev` (`origin/dev` `a6c9538` na hora da spec)
- Feature branch: `feat/lista-campanhas-componente`, que já existe, foi criada com `./dev.sh task lista campanhas-componente` e já traz dois commits que esta spec incorpora: `4af3b9c` (componente `ListaCampanhas`, `lib/campanhas.ts`, semente) e `833b61a` (`*.tsbuildinfo` fora do git). Não criar outra branch. A PR abre contra `dev` com `./dev.sh pr`.
- Pedido de PR: o rodapé cita `Card: #61`.

## Requisitos & critérios de aceite

Quem tem o papel `gestao` lista campanhas e vê o folder delas. Outro papel recebe 403 e sem token a resposta é 401; em nenhum dos dois casos a API devolve bytes.

1. **Padrão visual e paginação.** Dado a lista com mais de 20 campanhas, quando a tela abre `/cadastros/campanhas`, então a lista usa `Card`, `Table` e `Badge` do `apps/gestao/components/ui` (mesmo padrão de `cadastros/profissionais/page.tsx`), mostra 20 linhas por página, o rodapé diz `N–M de T`, e `Anterior`, números de página e `Próxima` navegam sem recarregar. Nenhuma classe `.panel`, `.btn` nem `<table>` solto sobra na página.
2. **Busca por nome e por intervalo de datas.**
   - Dado o campo `Busca`, quando o usuário digita, então a lista filtra por título ou subtítulo, sem diferenciar maiúsculas nem acentos (`vacinacao` acha `Vacinação`).
   - Dado os campos `De` e `Até` (`input type="date"`), quando o usuário preenche, então aparecem as campanhas cujo período `[inicio, fim]` tem ao menos um dia dentro de `[De, Até]` (extremos inclusos). Só `De` preenchido: `fim >= De`. Só `Até`: `inicio <= Até`.
   - Os três filtros combinam (E). Qualquer mudança volta à página 1.
   - Dado `De` depois de `Até`, então aparece `A data final não pode ser anterior à inicial.` (`role="alert"`) e o filtro de datas é ignorado: a lista continua filtrada só pelo texto.
   - Dado filtro sem resultado, então a tabela diz `Nenhuma campanha encontrada.`
3. **Miniatura.** Dado uma campanha com `temImagem`, quando a linha aparece, então a coluna `Folder` mostra a imagem (64 × 40 px, `object-cover`, `alt="Folder da campanha <título>"`) vinda de `GET /campanhas/:id/imagem`. Campanha sem imagem, ou imagem que falhou ao carregar, mostra um bloco neutro com o texto `Sem folder`. A lista não pede imagem de campanha sem `temImagem`.
4. **Endpoint da imagem.** Dado `GET /campanhas/:id/imagem`:
   - sem token ou token inválido → 401 `{ "mensagem": "Sessão inválida." }`; papel diferente de `gestao` → 403 `{ "mensagem": "Sem permissão para cadastrar campanha." }`;
   - `id` que não é UUID, ou campanha que não existe → 404 `{ "mensagem": "Campanha não encontrada." }`;
   - campanha sem `imagem_chave` → 404 `{ "mensagem": "A campanha não tem imagem." }`;
   - objeto ausente no balde → 404 `{ "mensagem": "A imagem da campanha não foi encontrada." }`;
   - falha ou timeout do MinIO, ou extensão de chave desconhecida → 503 `{ "mensagem": "Não foi possível carregar a imagem." }`;
   - sucesso → 200, corpo com os bytes, `Content-Type` `image/jpeg`, `image/png` ou `image/webp` conforme a extensão da chave, `Content-Length` com o tamanho, `Cache-Control: private, max-age=300` e `X-Content-Type-Options: nosniff`.
5. **Modal de pré-visualização.** Dado a lista, quando o usuário clica na linha, ou aciona com teclado o botão do título, então abre um modal com a campanha como a web a mostraria: folder em destaque (16:9, largura total do modal), título, subtítulo, `De DD/MM/AAAA a DD/MM/AAAA` e a descrição com as quebras de linha preservadas. O modal fecha com o botão `Fechar`, com `Esc` e com clique fora, devolve o foco ao botão do título da linha de onde saiu (também quando a abertura foi por clique na linha), e o fundo não rola. Dado `exibirNaWeb` falso, o modal acrescenta, acima da pré-visualização, o aviso `Esta campanha não aparece na web.`

Fora destes cinco, o contrato também exige, porque foram decididos para o implementador não escolher:

- A miniatura e o modal usam o arquivo original (até 5 MB). Não se gera versão reduzida.
- A busca e a paginação continuam no cliente, sobre a lista completa de `GET /campanhas`, como em `cadastros/profissionais`. Nenhum parâmetro novo na listagem.
- O modal é um componente da lista (`previa`, padrão `true`), para quem reutilizar a lista ganhar o modal junto.
- O modal usa `@radix-ui/react-dialog` (dependência nova do app da Gestão).
- Ordem das linhas: a que `ordenarCampanhas` já define (em andamento, agendadas, encerradas).
- `GET /campanhas` não muda: devolve `temImagem`, nunca a chave nem uma URL.

## Premissas medidas

Medidas em 16 dez 2026. "dev" é o ambiente local do checkout `-dev` (stack Docker de `./dev.sh sync`); "base" é `origin/dev` `a6c9538`.

- Hoje não existe endpoint de imagem · `curl -s -o /dev/null -w %{http_code} localhost:4010/campanhas/00000000-0000-0000-0000-000000000000/imagem` · `404` (rota inexistente) · 16/12/2026.
- O controller só tem `GET campanhas` e `POST campanhas` · `grep -n "@Get\|@Post" services/api/src/campanhas/campanhas.controller.ts` · linhas 37 e 42 · 16/12/2026.
- `PortasArquivo` só tem `guardar` e `apagar` · `services/api/src/campanhas/arquivos.ts:3-6` · a spec acrescenta `ler` · 16/12/2026.
- A listagem devolve `temImagem` e não a chave · `campanhas.service.ts:94-112` · sem mudança · 16/12/2026.
- A dev tem 13 campanhas e as 13 têm imagem · `docker exec todasaude-postgres psql -U todasaude -d todasaude -tAc "select count(*), count(imagem_chave) from campanha"` · `13|13` (12 da semente `./dev.sh seed` e 1 de teste manual) · 16/12/2026.
- O preflight de CORS aceita `authorization` vindo de `http://localhost:3013` · `curl -X OPTIONS localhost:4010/campanhas -H 'origin: http://localhost:3013' -H 'access-control-request-method: GET' -H 'access-control-request-headers: authorization'` · `Access-Control-Allow-Origin: http://localhost:3013`, `Access-Control-Allow-Headers: authorization` · o `fetch` com token ao endpoint novo não precisa de mudança em `cors.ts` · 16/12/2026.
- `@radix-ui/react-dialog` resolve e usa o mesmo `react-slot` do lockfile · `npm view @radix-ui/react-dialog version peerDependencies dependencies.@radix-ui/react-slot` · `1.3.4`, peers `react ^19`, `react-slot 1.5.3`, igual a `pnpm-lock.yaml:1036` · 16/12/2026.
- O container da Gestão roda `pnpm install` (sem `--frozen-lockfile`) ao subir e monta o checkout de onde o compose foi chamado (`../../:/repo`), que é o `-dev` · `apps/gestao/docker-compose.yml:22,30` · o `pnpm` do host não existe e `docker exec todasaude-gestao` escreveria no `-dev`, que não recebe código · 16/12/2026.
- (Emenda de 16/12/2026, achada no `/gm-plan-tasks`.) O lockfile do worktree da task regenera com um container descartável da imagem `todasaude-node:dev` · numa cópia em `/tmp` (`git ls-files` dos `package.json`, `pnpm-lock.yaml` e `pnpm-workspace.yaml`) com `@radix-ui/react-dialog ^1.3.4` em `apps/gestao/package.json`, `docker run --rm -u 1000:1000 -v /tmp/lock-test:/repo -w /repo -e HOME=/tmp todasaude-node:dev pnpm install --lockfile-only` · `resolved 710`, `Done in 16.8s`, e o lockfile ganhou `'@radix-ui/react-dialog@1.3.4'` (linha 1048) · 16/12/2026.
- (Emenda de 16/12/2026, achada na validação em dev.) O Radix **não** devolve o foco a quem o tinha na abertura: `onCloseAutoFocus` do `Dialog` faz `preventDefault()` e `context.triggerRef.current?.focus()`, e sem `DialogTrigger` o `triggerRef` é nulo · `apps/gestao/node_modules/@radix-ui/react-dialog/dist/index.mjs:194-197`; no navegador, abrir pela linha e fechar com `Esc` deixou `document.activeElement` no `BODY` · 16/12/2026. A lista guarda o botão do título em `retornoFoco` ao abrir (clique no botão ou na linha) e o devolve em `onCloseAutoFocus` com `preventDefault()`. As frases «Radix fornece … devolução do foco» e «o Radix devolve o foco ao elemento que o tinha na abertura» acima valem só até esta emenda.
- (Emenda de 16/12/2026, pedido do usuário na validação em dev.) A lista passa a mostrar **15** linhas por página, não 20 (`tamanhoPagina = 15`); onde esta spec diz 20 por página (critério 1, `Technical Decisions`), vale 15. O risco das imagens por página cai na mesma proporção (15 × 5 MB).
- (Emenda de 16/12/2026, segundo pedido do usuário na validação em dev.) O filtro ganha os botões **Buscar** e **Limpar** e deixa de agir a cada tecla: os campos `Busca`, `De` e `Até` escrevem num rascunho, e a lista só aplica o filtro quando o usuário aciona `Buscar` (clique ou `Enter` num campo, por ser um `<form>`); `Limpar` esvazia os campos e o filtro aplicado de uma vez. Onde o critério 2 diz «quando o usuário digita» ou «quando o usuário preenche», vale «quando o usuário aciona Buscar». O aviso de intervalo invertido segue imediato, lendo os campos, e o filtro de datas ainda é ignorado enquanto o intervalo estiver invertido.
- A suíte da API passa na base · `node --test services/api/test/campanhas.test.ts` no checkout `-dev` · 30 de 30 · 16/12/2026.
- A suíte da Gestão e o `tsc` passam na branch · `node --test apps/gestao/test/campanhas.test.ts apps/gestao/test/campanhas-lista.test.ts` e `tsc --noEmit -p apps/gestao` · 10 de 10, `tsc` sem erros · 16/12/2026.
- `StreamableFile`, `Header` e `Param` existem em `@nestjs/common` 11.2.12 e `StreamableFile` aceita `{ type, length }` · `grep` em `node_modules/.pnpm/@nestjs+common@11.2.12*/node_modules/@nestjs/common` (`index.d.ts:5`, `file-stream/streamable-file.d.ts:15`, `decorators/http/header.decorator.d.ts:15`) · sem dependência nova na API · 16/12/2026.
- `TableRow` repassa `onClick` e `className` à `<tr>` · `apps/gestao/components/ui/table.tsx:33-38` · a linha clicável não precisa de wrapper · 16/12/2026.
- O MinIO usa as credenciais de administrador hoje, por isso `GetObject` não precisa de permissão nova · `services/api/docker-compose.yml:33-35` e `dev/compartilhado/docker-compose.yml:104-105` · quando a #48 restringir o usuário, ele precisa de `s3:GetObject` em `fotos/campanha/*` · 16/12/2026.

## Technical Overview

Cinco peças, nesta ordem de dependência:

1. **API**: `PortasArquivo.ler`, o adaptador MinIO com `GetObject` e `GET /campanhas/:id/imagem` protegido por `exigirGestao`.
2. **Cliente**: `baixarImagemCampanha` em `packages/api-client` devolve o `Blob`.
3. **UI base**: `components/ui/dialog.tsx` no padrão shadcn sobre `@radix-ui/react-dialog`.
4. **Componentes**: `CampanhaWeb` (a pré-visualização) e `ListaCampanhas` com filtro de datas, miniatura e modal. A lógica pura (intervalo de datas) fica em `lib/campanhas.ts`.
5. **Página**: `campanhas/page.tsx` passa `base` e `token` à lista.

O navegador não manda o token numa tag `<img>`, então a tela faz `fetch` com o cabeçalho `Authorization`, guarda o `Blob` num endereço temporário (`URL.createObjectURL`) e usa esse endereço como `src`.

## Implementation Details

### API — porta de arquivo e adaptador MinIO

`services/api/src/campanhas/arquivos.ts` passa a ser:

```ts
export const ARQUIVOS_CAMPANHA = Symbol("arquivos-campanha");

export type PortasArquivo = {
  guardar(entrada: { chave: string; bytes: Buffer; tipo: string }): Promise<void>;
  apagar(entrada: { chave: string }): Promise<void>;
  ler(entrada: { chave: string }): Promise<{ bytes: Buffer } | null>;
};
```

`ler` devolve `null` quando o objeto não existe e lança em qualquer outra falha.

`services/api/src/campanhas/minio.ts`: importar `GetObjectCommand` de `@aws-sdk/client-s3` e acrescentar ao objeto devolvido por `minioDaCampanha()`:

```ts
async ler(entrada) {
  exigirChaveDaCampanha(entrada.chave);
  const s3 = clienteS3();
  try {
    const resposta = await s3.send(new GetObjectCommand({ Bucket: BALDE, Key: entrada.chave }));
    if (!resposta.Body) return null;
    return { bytes: Buffer.from(await resposta.Body.transformToByteArray()) };
  } catch (erro) {
    const falha = erro as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (falha.name === "NoSuchKey" || falha.$metadata?.httpStatusCode === 404) return null;
    throw erro;
  }
},
```

O cliente S3 já tem `requestTimeout` de 15 s e `maxAttempts: 1` (`minio.ts:35-41`): o `ler` herda.

### API — serviço

`services/api/src/campanhas/campanhas.service.ts`, depois de `listarCampanhas` (linha 112), exportar:

```ts
const TIPOS_DE_IMAGEM: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function lerImagemCampanha(
  pedido: { autorizacao?: string; id: string },
  deps: DependenciasCampanha,
): Promise<{ bytes: Buffer; tipo: string }> {
  await exigirGestao(pedido.autorizacao, deps, SEM_PERMISSAO);
  if (!UUID.test(pedido.id)) throw new ErroHttp(404, "Campanha não encontrada.");
  const linha = await deps.pool.query<{ chave: string | null }>(
    "select imagem_chave as chave from campanha where id = $1",
    [pedido.id],
  );
  if (linha.rowCount === 0) throw new ErroHttp(404, "Campanha não encontrada.");
  const chave = linha.rows[0]?.chave ?? null;
  if (chave === null) throw new ErroHttp(404, "A campanha não tem imagem.");
  const tipo = TIPOS_DE_IMAGEM[chave.split(".").pop()?.toLowerCase() ?? ""];
  if (!tipo) throw new ErroHttp(503, "Não foi possível carregar a imagem.");
  let objeto: { bytes: Buffer } | null;
  try {
    objeto = await deps.arquivos.ler({ chave });
  } catch (erro) {
    Logger.error(`campanha ${pedido.id}: falha ao ler imagem ${chave}: ${resumirErro(erro)}`);
    throw new ErroHttp(503, "Não foi possível carregar a imagem.");
  }
  if (objeto === null) throw new ErroHttp(404, "A imagem da campanha não foi encontrada.");
  return { bytes: objeto.bytes, tipo };
}
```

`DependenciasCampanha`, `SEM_PERMISSAO` (linha 10), `ErroHttp`, `Logger` e `resumirErro` já existem no arquivo.

### API — controller

`services/api/src/campanhas/campanhas.controller.ts`: importar `Header`, `Param` e `StreamableFile` de `@nestjs/common`, importar `lerImagemCampanha` e acrescentar, entre `listar` e `criar`:

```ts
@Get("campanhas/:id/imagem")
@Header("Cache-Control", "private, max-age=300")
@Header("X-Content-Type-Options", "nosniff")
async imagem(@Param("id") id: string, @Headers("authorization") autorizacao?: string) {
  const { bytes, tipo } = await this.chamar(() =>
    lerImagemCampanha({ autorizacao, id }, this.deps()),
  );
  return new StreamableFile(bytes, { type: tipo, length: bytes.length });
}
```

Erro devolve o JSON `{ mensagem }` por `chamar`, como nas outras rotas. Não mexer em `cors.ts`.

### Cliente — `packages/api-client`

`src/campanhas.ts` acrescenta, sem alterar `pedir`:

```ts
export async function baixarImagemCampanha(
  base: string,
  token: string,
  id: string,
): Promise<Resposta<Blob>> {
  let resposta: Response;
  try {
    resposta = await fetch(urlDaApi(base, `/campanhas/${encodeURIComponent(id)}/imagem`), {
      headers: { authorization: `Bearer ${token}` },
    });
  } catch {
    return { ok: false, status: 0, mensagem: "A API ainda não respondeu." };
  }
  if (!resposta.ok) {
    let mensagem = "A API ainda não respondeu.";
    try {
      const json = (await resposta.json()) as { mensagem?: unknown };
      if (typeof json.mensagem === "string") mensagem = json.mensagem;
    } catch {
      // corpo que não é JSON mantém a mensagem padrão
    }
    return { ok: false, status: resposta.status, mensagem };
  }
  return { ok: true, status: resposta.status, corpo: await resposta.blob() };
}
```

`src/index.ts:26` passa a exportar `baixarImagemCampanha` junto de `criarCampanha` e `listarCampanhas`.

### Gestão — `lib/campanhas.ts`

Acrescentar:

```ts
export function intervaloValido(de: string, ate: string) {
  return !(de && ate && de > ate);
}

export function filtrarPorPeriodo<T extends { inicio: string; fim: string }>(
  campanhas: T[],
  de: string,
  ate: string,
): T[] {
  if (!intervaloValido(de, ate)) return campanhas;
  return campanhas.filter(
    (campanha) => (!de || campanha.fim >= de) && (!ate || campanha.inicio <= ate),
  );
}
```

As datas são `AAAA-MM-DD` (o valor do `input type="date"` e o formato da API), então comparam como texto.

### Gestão — `components/ui/dialog.tsx`

Dependência nova em `apps/gestao/package.json`: `"@radix-ui/react-dialog": "^1.3.4"`; o `pnpm-lock.yaml` é regenerado, a partir da raiz do worktree da task, com um container descartável (`docker run --rm -u 1000:1000 -v "$PWD":/repo -w /repo -e HOME=/tmp todasaude-node:dev pnpm install --lockfile-only`) e entra no commit. Nunca com `docker exec todasaude-gestao`, que monta o checkout `-dev` (emenda de 16/12/2026, ver `## Premissas medidas`). Componente no padrão shadcn, com `cn` de `@/lib/utils`:

```tsx
"use client";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTitle = DialogPrimitive.Title;
export const DialogDescription = DialogPrimitive.Description;

export function DialogContent({ className, children, ...props }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
      <DialogPrimitive.Content
        className={cn(
          "fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-border bg-background p-4 shadow-lg",
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close className="absolute top-3 right-3 rounded-md px-2 py-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          Fechar
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
```

Radix fornece `Esc`, clique fora, foco preso, devolução do foco e bloqueio de rolagem.

### Gestão — `components/campanha-web.tsx`

Componente de apresentação, sem estado e sem `"use client"`:

```tsx
export function CampanhaWeb({ campanha, imagemUrl }: { campanha: Campanha; imagemUrl: string | null }) {
  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      {imagemUrl ? (
        <img src={imagemUrl} alt={`Folder da campanha ${campanha.titulo}`} className="aspect-video w-full object-cover" />
      ) : (
        <div className="flex aspect-video w-full items-center justify-center bg-secondary text-sm text-muted-foreground">Sem folder</div>
      )}
      <div className="flex flex-col gap-2 p-5">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">{campanha.titulo}</h2>
        {campanha.subtitulo ? <p className="text-lg text-muted-foreground">{campanha.subtitulo}</p> : null}
        <p className="text-sm font-medium text-foreground">
          De {dataBr(campanha.inicio)} a {dataBr(campanha.fim)}
        </p>
        <p className="whitespace-pre-line text-base text-foreground">{campanha.descricao}</p>
      </div>
    </article>
  );
}
```

Importa `Campanha` de `@todasaude/api-client` e `dataBr` de `@/lib/campanhas`. É o ponto de reaproveitamento para a página pública que o site vier a ter.

### Gestão — `components/use-imagens-campanha.ts`

Hook `"use client"` que mantém os endereços temporários só das campanhas visíveis:

```ts
export function useImagensCampanha(base: string, token: string, visiveis: Campanha[]) {
  const [urls, setUrls] = useState<Record<string, string | null>>({});
  const vivas = useRef(new Map<string, string>());
  const chave = visiveis.filter((c) => c.temImagem).map((c) => c.id).join(",");

  useEffect(() => {
    const ids = new Set(chave ? chave.split(",") : []);
    let ativo = true;
    for (const [id, url] of vivas.current) {
      if (!ids.has(id)) {
        URL.revokeObjectURL(url);
        vivas.current.delete(id);
      }
    }
    setUrls((atual) => Object.fromEntries(Object.entries(atual).filter(([id]) => ids.has(id))));
    for (const id of ids) {
      if (vivas.current.has(id)) continue;
      void baixarImagemCampanha(base, token, id).then((resposta) => {
        if (!ativo) return;
        if (!resposta.ok) {
          setUrls((atual) => ({ ...atual, [id]: null }));
          return;
        }
        const url = URL.createObjectURL(resposta.corpo);
        vivas.current.set(id, url);
        setUrls((atual) => ({ ...atual, [id]: url }));
      });
    }
    return () => {
      ativo = false;
    };
  }, [base, token, chave]);

  useEffect(
    () => () => {
      for (const url of vivas.current.values()) URL.revokeObjectURL(url);
      vivas.current.clear();
    },
    [],
  );

  return urls;
}
```

`urls[id]` é uma `string` (pronta), `null` (falhou) ou ausente (carregando); a tela trata `null` e ausente como `Sem folder`. Um `fetch` que termina depois de o `id` sair da página (`ativo` ainda verdadeiro, `id` fora de `ids`) cria um endereço que o próximo efeito revoga, porque `vivas` o contém: está coberto.

### Gestão — `components/lista-campanhas.tsx`

Parte do arquivo que a branch já tem. Mudanças:

- Props novas: `base: string`, `token: string`, `previa?: boolean` (padrão `true`).
- `ColunaCampanha` continua com as cinco chaves; o padrão passa a `["folder", "titulo", "periodo", "situacao", "web"]`. A coluna `folder` deixa de mostrar `Sim`/`Não` e mostra a miniatura (`<img className="h-10 w-16 rounded object-cover">` ou `<div className="flex h-10 w-16 items-center justify-center rounded bg-secondary text-xs text-muted-foreground">Sem folder</div>`).
- Estado novo: `de`, `ate` (strings, `""`), `aberta: Campanha | null`. A cadeia vira `filtrarPorPeriodo(filtrarCampanhas(ordenarCampanhas(campanhas, referencia), termo), de, ate)`.
- A linha da busca ganha dois campos ao lado de `Busca`, com `label` `De` e `Até`, `input type="date"`, mesmo `controle` de estilo; `onChange` de qualquer filtro chama `setPagina(1)`. Quando `!intervaloValido(de, ate)`, o aviso `A data final não pode ser anterior à inicial.` aparece com `role="alert"` e o campo `Até` recebe `aria-invalid`.
- O texto vazio vale para qualquer filtro ativo: `termo.trim() || de || ate` mostra `Nenhuma campanha encontrada.`
- `const imagens = useImagensCampanha(base, token, fatia)`.
- `<TableRow>` ganha `className="cursor-pointer"` e, quando `previa`, este `onClick`, que põe o foco no botão do título antes de abrir (o Radix devolve o foco ao elemento que o tinha na abertura, e uma `<tr>` não recebe foco):

```tsx
onClick={(evento) => {
  evento.currentTarget.querySelector<HTMLButtonElement>("button[data-abrir]")?.focus();
  setAberta(campanha);
}}
```

  O título vira `<button type="button" data-abrir className="text-left font-semibold ...">` com `onClick={(evento) => { evento.stopPropagation(); setAberta(campanha); }}`, para o teclado alcançar a ação sem disparar a linha duas vezes.
- Ao fim do `Card`, quando `previa`:

```tsx
<Dialog open={aberta !== null} onOpenChange={(aberto) => { if (!aberto) setAberta(null); }}>
  <DialogContent>
    <DialogTitle className="sr-only">Pré-visualização na web: {aberta?.titulo}</DialogTitle>
    <DialogDescription className="sr-only">Como a campanha aparece para o cidadão.</DialogDescription>
    {aberta && !aberta.exibirNaWeb ? (
      <p className="mb-3 text-sm font-medium text-foreground">Esta campanha não aparece na web.</p>
    ) : null}
    {aberta ? <CampanhaWeb campanha={aberta} imagemUrl={imagens[aberta.id] ?? null} /> : null}
  </DialogContent>
</Dialog>
```

O modal só abre de uma linha da página atual, então `imagens[aberta.id]` já está carregada ou falhou.

### Gestão — `app/cadastros/campanhas/page.tsx`

A chamada vira `<ListaCampanhas campanhas={campanhas} base={urlDaApiPublica()} token={sessao.token} />`. `sessao.token` existe nesse ponto: o retorno antecipado da linha `if (sessao.estado !== "token" || ...)` já garante o estado.

## File Change Summary

- `services/api/src/campanhas/arquivos.ts` — `ler` na porta.
- `services/api/src/campanhas/minio.ts` — `GetObjectCommand` e `ler`.
- `services/api/src/campanhas/campanhas.service.ts` — `lerImagemCampanha`.
- `services/api/src/campanhas/campanhas.controller.ts` — `GET campanhas/:id/imagem`.
- `services/api/test/campanhas.test.ts` — `ler` no `arquivoFalso` e os testes novos.
- `packages/api-client/src/campanhas.ts` — `baixarImagemCampanha`.
- `packages/api-client/src/index.ts` — exporta `baixarImagemCampanha`.
- `apps/gestao/package.json` e `pnpm-lock.yaml` — `@radix-ui/react-dialog`.
- `apps/gestao/components/ui/dialog.tsx` — novo.
- `apps/gestao/components/campanha-web.tsx` — novo.
- `apps/gestao/components/use-imagens-campanha.ts` — novo.
- `apps/gestao/components/lista-campanhas.tsx` — datas, miniatura, modal, props `base`/`token`/`previa`.
- `apps/gestao/lib/campanhas.ts` — `intervaloValido`, `filtrarPorPeriodo`.
- `apps/gestao/app/cadastros/campanhas/page.tsx` — passa `base` e `token`.
- `apps/gestao/test/campanhas.test.ts` e `apps/gestao/test/campanhas-lista.test.ts` — ajustados e ampliados.
- `AMBIENTE-DEV.md` — sem mudança.

## Migrations & compatibilidade

N/A — nenhuma tabela, coluna ou chave muda. O endpoint é aditivo: clientes antigos continuam usando `GET /campanhas` sem alteração, e `PortasArquivo` ganha um método que só `minioDaCampanha` (`minio.ts`) e o `arquivoFalso` dos testes (`services/api/test/campanhas.test.ts`) implementam. Os outros arquivos que citam o tipo (`campanhas.service.ts`, `campanhas.controller.ts`, `app.module.ts`) só o consomem, e o `app.module.ts` recebe a instância pronta (`grep -rn PortasArquivo services packages apps`, 16/12/2026).

## Rollback

Reverter o merge da PR em `dev`. Nada foi gravado: o endpoint só lê, e a dependência sai junto com o `package.json` e o lockfile. Depois de um revert, `./dev.sh sync` recria o stack.

## Verificação pós-deploy

N/A para produção — a feature só roda no ambiente dev, não toca dado, regra de faturamento nem schema. A validação em dev, depois de `./dev.sh sync` e `./dev.sh seed`, está nos critérios 1 a 5 e fica como checklist do card: (a) a lista abre com 13 campanhas e miniaturas; (b) `De` 01/12/2026 e `Até` 31/12/2026 mostram só as campanhas com período nesse intervalo; (c) clicar em `Outubro Rosa` abre o modal com o folder e as datas; (d) `Esc` fecha e o foco volta à linha; (e) `curl localhost:4010/campanhas/<id>/imagem` sem token responde 401.

## Plano de testes

API — `services/api/test/campanhas.test.ts` (`arquivoFalso` ganha `ler(entrada)`: devolve `guardados.get(chave)` como `{ bytes }` ou `null`, e lança `Error("minio fora")` quando `falharLer` for verdadeiro; o tipo `ArquivoFalso` ganha `falharLer: boolean`):

| Critério | Caso |
| --- | --- |
| 4 | `lê a imagem guardada com o tipo da extensão`: cria campanha com JPEG pelo serviço, `lerImagemCampanha` devolve os mesmos bytes e `image/jpeg` (repetir com PNG e WebP em um `test` só) |
| 4 | `imagem: sem token 401, outro papel 403, id que não é UUID 404, campanha inexistente 404, sem imagem 404` |
| 4 | `imagem: objeto ausente no balde responde 404 com a mensagem própria` (apaga a chave do `guardados` antes de ler) |
| 4 | `imagem: MinIO fora responde 503` (`falharLer = true`) |
| 4 | `GET /campanhas/:id/imagem pela HTTP` com `subirNest`: 200, `content-type: image/png`, `content-length`, `cache-control: private, max-age=300`, `x-content-type-options: nosniff` e os bytes idênticos; sem token, 401 com corpo JSON `{ mensagem }` |
| 4 | `adaptador ler: servidor falso devolve 200 com corpo e 404 NoSuchKey`: segue o padrão do teste `adaptador recusa chave fora de campanha/` (linha 960): 200 → bytes; 404 → `null`; chave fora do prefixo → rejeita com `/fora do prefixo campanha/` sem pedido ao servidor |

Gestão — `apps/gestao/test/campanhas-lista.test.ts` (lógica, executa o código):

| Critério | Caso |
| --- | --- |
| 2 | `filtrarPorPeriodo` com campanha que termina no dia `De`, que começa no dia `Até`, que termina um dia antes de `De`, que começa um dia depois de `Até`, só `De`, só `Até`, nenhum dos dois |
| 2 | `intervaloValido("2026-12-10", "2026-12-01")` é falso; `filtrarPorPeriodo` com esse intervalo devolve a lista inteira |

Gestão — `apps/gestao/test/campanhas.test.ts` (leitura de fonte, como o resto do arquivo):

| Critério | Caso |
| --- | --- |
| 1 | a página usa `ListaCampanhas` com `base={urlDaApiPublica()}` e `token={sessao.token}` e não contém `className="panel"`, `className="btn` nem `<table` |
| 2 | o componente tem `type="date"` duas vezes, os rótulos `De` e `Até` e o texto `A data final não pode ser anterior à inicial.` |
| 3 | o componente usa `useImagensCampanha`, `alt={`Folder da campanha` e `Sem folder`; o hook chama `baixarImagemCampanha` só para `temImagem` e chama `URL.revokeObjectURL` |
| 4 | `packages/api-client/src/index.ts` exporta `baixarImagemCampanha` e o `fetch` usa `/campanhas/${...}/imagem` com `authorization` |
| 5 | o componente importa `Dialog` de `@/components/ui/dialog`, tem `Esta campanha não aparece na web.` e `CampanhaWeb`; `ui/dialog.tsx` importa `@radix-ui/react-dialog`; `campanha-web.tsx` tem `whitespace-pre-line` e `aspect-video` |

Comportamento do modal (Esc, clique fora, foco, rolagem) é do Radix e não ganha teste automatizado: fica na validação em dev (itens c e d acima). Typecheck: `tsc --noEmit -p apps/gestao` e `tsc --noEmit -p services/api` sem erros; o `CLAUDE.md` do workspace declara que não há CI.

## Technical Decisions

- **Endpoint com token em vez de URL assinada ou balde público** (decidido no Q&A): a imagem só chega a quem tem papel `gestao`, o MinIO continua só alcançável pela API e nada de endereço interno vaza. Custo: o navegador baixa por `fetch` e usa `Blob`, não `<img src>` direto.
- **Original reduzido por CSS** (decidido no Q&A): nenhuma biblioteca de imagem nova e nenhuma mudança no envio. Risco registrado: até 20 imagens de 5 MB por página (100 MB no pior caso). Mitigação desta spec: o hook só mantém os endereços da página visível. A redução real (reencodar e gerar miniatura) é da #50.
- **Radix Dialog em vez de `<dialog>` nativo** (decidido no Q&A): segue o padrão shadcn do app, ao custo de uma dependência.
- **Busca e paginação no cliente** (padrão existente): a lista completa já chega em `GET /campanhas`, como acontece na lista de profissionais. Com volume que obrigue paginar no servidor, a mudança é de contrato e vira card próprio.
- **Intervalo por sobreposição** (decidido no Q&A de `gm-card`): `De/Até` mostra a campanha que tenha qualquer dia no intervalo.
- **Intervalo invertido não zera a lista**: mostra o aviso e ignora as datas. Zerar a lista deixaria o usuário sem saber se o problema é a busca ou as datas.
- **Modal dentro da lista, ligável por `previa`**: quem reutilizar a lista ganha a pré-visualização sem montar o estado. `previa={false}` desliga modal e clique.
- **`CampanhaWeb` separado**: é o desenho do cidadão e não depende da lista, então a página pública do site pode usá-lo.
- **Aviso para campanha fora da web** em vez de esconder o modal: quem cadastra precisa conferir também o que ainda não vai ao ar.
- **Chave da miniatura é a campanha, não a URL**: o `Cache-Control: private, max-age=300` deixa o navegador reaproveitar o arquivo ao voltar de página sem expor a imagem a cache compartilhado.

## Coding Standards

- Português nos nomes e mensagens, como o resto do projeto; sem `any`.
- Mensagens de erro da API em `{ mensagem }`, via `ErroHttp` e `chamar`.
- Sem comentários que repetem o código; só os que explicam um porquê.
- Estilo de componente: Tailwind e os componentes de `components/ui`, sem CSS global novo e sem `style` além do objeto `controle` que a lista já usa nos campos.
- Nada além do especificado: sem edição, exclusão, filtro por situação nem ordenação por coluna.
