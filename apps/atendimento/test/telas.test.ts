// @ts-nocheck — o runner exige o sufixo .ts; o tsconfig deste app não liga allowImportingTsExtensions.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { entrar, estacao, home, primeiraSenha } from "../app/textos.ts";

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../app");
const ler = (arquivo) => readFileSync(path.join(app, arquivo), "utf8");

/** Devolve o texto de cada chamada `fetch(...)`, do nome até o parêntese que a fecha. */
function chamadasDeFetch(fonte) {
  return [...fonte.matchAll(/\bfetch\(/g)].map(({ index }) => {
    let abertos = 0;
    for (let fim = index + "fetch".length; fim < fonte.length; fim += 1) {
      if (fonte[fim] === "(") abertos += 1;
      if (fonte[fim] === ")") abertos -= 1;
      if (abertos === 0) return fonte.slice(index, fim + 1);
    }
    throw new Error("fetch( sem fechamento");
  });
}

test("a estação de demonstração não toca rede, storage nem credencial", () => {
  for (const arquivo of ["estacao/demo.ts", "estacao/estacao-view.tsx"]) {
    const fonte = ler(arquivo);
    for (const proibido of ["fetch(", "localStorage", "sessionStorage", "indexedDB", "credencial"]) {
      assert.ok(!fonte.includes(proibido), `${arquivo} contém ${proibido}`);
    }
    assert.doesNotMatch(fonte, /^import (?!type\b)[^;]*from "[./]*sessao/m, arquivo);
  }
});

test("sessao.ts não importa nenhum módulo", () => {
  assert.doesNotMatch(ler("sessao.ts"), /^import /m);
});

test("a estação reconsulta a sessão ao voltar o foco, no máximo a cada 60 s", () => {
  const fonte = ler("estacao/page.tsx");
  assert.ok(fonte.includes('addEventListener("visibilitychange"'));
  assert.ok(fonte.includes('removeEventListener("visibilitychange"'));
  assert.ok(fonte.includes("60_000"));
});

test("a estação abre mesmo quando o navegador não regrava o papel atual", () => {
  assert.match(
    ler("estacao/page.tsx"),
    /try \{\s*guardarSessao\(token, atual\);\s*\} catch \{[^}]*\}\s*\}\s*setUsuario\(atual\);\s*setEstado\("pronto"\);/,
  );
});

test("trocar de paciente limpa o rascunho da conduta", () => {
  assert.match(
    ler("estacao/estacao-view.tsx"),
    /function escolherPaciente\(id: string\) \{[^}]*limparFormulario\(tipoConduta\);\s*\}/,
  );
});

test("depois de Sair, nenhuma consulta em curso redireciona a estação", () => {
  const fonte = ler("estacao/page.tsx");
  assert.ok(
    fonte.includes("const descartada = () => saindoRef.current || consultaRef.current !== numero;"),
  );
  const redirecionamentos = [...fonte.matchAll(/window\.location\.replace\(/g)];
  assert.equal(redirecionamentos.length, 3);
  for (const { index } of redirecionamentos) {
    const ultimaEspera = fonte.lastIndexOf("await ", index);
    assert.ok(fonte.slice(ultimaEspera, index).includes("if (descartada()) return;"));
  }
});

test("nenhum arquivo do app aponta para esqueci-senha até o #40 criar a rota", () => {
  const arquivos = readdirSync(app, { recursive: true, withFileTypes: true }).filter((item) =>
    item.isFile(),
  );
  assert.ok(arquivos.length > 0);
  for (const { parentPath, name } of arquivos) {
    const caminho = path.join(parentPath, name);
    assert.ok(!caminho.includes("esqueci-senha"), caminho);
    assert.ok(!readFileSync(caminho, "utf8").includes("esqueci-senha"), caminho);
  }
});

test("a homepage troca o botão pela sessão e nunca revoga nem apaga", () => {
  const fonte = ler("page.tsx");
  assert.ok(fonte.includes("home.entrar"));
  assert.ok(fonte.includes("home.abrir"));
  assert.ok(!fonte.includes("revogar"));
  assert.ok(!fonte.includes("esquecerSessao"));
});

test("um envio do formulário de /entrar descarta a consulta da sessão antiga", () => {
  const fonte = ler("entrar/page.tsx");
  const envio = fonte.indexOf("enviosRef.current += 1");
  assert.ok(envio > 0 && envio < fonte.indexOf("await entrarComSenha("));
  const guarda = fonte.indexOf("enviosRef.current !== envios");
  assert.ok(guarda > fonte.indexOf("await consultarAcesso("));
  assert.ok(guarda < fonte.indexOf('window.location.assign("/estacao")'));
});

test("um login que falha confere de novo a sessão antiga, sem sair do formulário", () => {
  const fonte = ler("entrar/page.tsx");
  const envio = fonte.slice(fonte.indexOf("async function aoEnviar("), fonte.indexOf("  return (\n    <Cartao"));
  assert.equal(envio.match(/conferirDepoisDaFalha\(\);/g)?.length, 2);
  assert.ok(fonte.includes("setConferencia({ navegar: false })"));
  assert.ok(fonte.includes('if (conferencia.navegar) window.location.assign("/estacao")'));
  assert.ok(
    fonte.includes('if (conferencia.navegar) window.location.assign("/entrar/primeira-senha")'),
  );
});

test("os formulários com senha nunca a enviam pela URL", () => {
  for (const arquivo of ["entrar/page.tsx", "entrar/primeira-senha/page.tsx"]) {
    const formularios = ler(arquivo).match(/<form\b[^>]*>/g) ?? [];
    assert.equal(formularios.length, 1, arquivo);
    assert.ok(formularios[0].includes('method="post"'), arquivo);
  }
});

test("as telas que mostram Saindo… recarregam quando o navegador as restaura", () => {
  const gancho = ler("recarregar-ao-voltar.ts");
  assert.ok(gancho.includes('addEventListener("pageshow"'));
  assert.ok(gancho.includes("evento.persisted"));
  for (const arquivo of ["estacao/page.tsx", "entrar/primeira-senha/page.tsx"]) {
    assert.ok(ler(arquivo).includes("useRecarregarAoVoltar();"), arquivo);
  }
});

test("as telas usam as frases exatas dos critérios de aceite", () => {
  assert.equal(home.h1, "Estação de Atendimento da UBS");
  assert.equal(entrar.erroPerfil, "Esta entrada é só para profissionais ativos da equipe.");
  assert.equal(primeiraSenha.concluido, "Senha atualizada. Entre de novo com ela.");
  assert.equal(estacao.demoTitulo, "Modo demonstração clínica");
});

test("credencial.ts revoga com DELETE e põe prazo em cada fetch", () => {
  const chamadas = chamadasDeFetch(ler("credencial.ts"));
  assert.ok(chamadas.length > 0);
  for (const chamada of chamadas) assert.ok(chamada.includes("AbortSignal.timeout("), chamada);
  assert.ok(
    chamadas.some(
      (chamada) =>
        chamada.includes("/v1/sessoes/atual") && chamada.includes('method: "DELETE"'),
    ),
  );
});
