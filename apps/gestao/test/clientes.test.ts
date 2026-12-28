import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  clienteEscolhidoInicial,
  corpoComCliente,
  unidadesDoCliente,
} from "../lib/cliente-cadastro.ts";

const pacienteNovo = readFileSync("apps/gestao/app/cadastros/pacientes/novo/page.tsx", "utf8");
const pacienteEdicao = readFileSync("apps/gestao/app/cadastros/pacientes/[id]/page.tsx", "utf8");
const pacienteForm = readFileSync("apps/gestao/app/cadastros/pacientes/formulario.tsx", "utf8");
const profissionalNovo = readFileSync("apps/gestao/app/cadastros/profissionais/novo/page.tsx", "utf8");
const profissionalEdicao = readFileSync("apps/gestao/app/cadastros/profissionais/[id]/page.tsx", "utf8");
const profissionalForm = readFileSync("apps/gestao/app/cadastros/profissionais/formulario.tsx", "utf8");
const unidadeNovo = readFileSync("apps/gestao/app/cadastros/unidades/novo/page.tsx", "utf8");
const unidadeEdicao = readFileSync("apps/gestao/app/cadastros/unidades/[id]/page.tsx", "utf8");
const campanhaNovo = readFileSync("apps/gestao/app/cadastros/campanhas/novo/page.tsx", "utf8");

test("com um cliente, o select do admin já vem escolhido", () => {
  assert.equal(clienteEscolhidoInicial([{ id: "95c1e000-0000-4000-8000-000000000095" }]), "95c1e000-0000-4000-8000-000000000095");
});

test("com dois clientes, o select começa vazio", () => {
  assert.equal(
    clienteEscolhidoInicial([
      { id: "95c1e000-0000-4000-8000-000000000095" },
      { id: "95c1e000-0000-4000-8000-000000000096" },
    ]),
    "",
  );
});

test("sem cliente escolhido, o select de unidade fica vazio", () => {
  const unidades = [
    { id: "u1", clienteId: "c1" },
    { id: "u2", clienteId: "c2" },
  ];
  assert.deepEqual(unidadesDoCliente(unidades, ""), []);
  assert.deepEqual(unidadesDoCliente(unidades, "c1"), [{ id: "u1", clienteId: "c1" }]);
});

test("a criação leva clienteId e a alteração não", () => {
  assert.deepEqual(corpoComCliente({ nome: "Ana" }, "c1"), { nome: "Ana", clienteId: "c1" });
  assert.deepEqual(corpoComCliente({ nome: "Ana" }, ""), { nome: "Ana" });
});

test("os cadastros novos do admin listam clientes e enviam clienteId", () => {
  for (const fonte of [pacienteNovo, profissionalNovo, unidadeNovo, campanhaNovo]) {
    assert.ok(fonte.includes("listarClientes"));
    assert.ok(fonte.includes("clienteEscolhidoInicial"));
    assert.ok(fonte.includes("clienteId"));
  }
  assert.ok(pacienteNovo.includes("corpoComCliente"));
  assert.ok(profissionalNovo.includes("corpoComCliente"));
  assert.ok(unidadeNovo.includes("criarUnidade"));
  assert.ok(unidadeNovo.includes("clienteId"));
  assert.ok(campanhaNovo.includes("criarCampanha"));
  assert.ok(campanhaNovo.includes("clienteId"));
  assert.ok(pacienteForm.includes("Cliente"));
  assert.ok(profissionalForm.includes("Cliente"));
  assert.ok(unidadeNovo.includes("Cliente"));
  assert.ok(campanhaNovo.includes("Cliente"));
});

test("trocar o cliente no paciente novo limpa a unidade", () => {
  assert.ok(pacienteNovo.includes("unidadesDoCliente"));
  assert.ok(pacienteNovo.includes('unidadeId: ""') || pacienteNovo.includes("unidadeId: \"\""));
});

test("a edição não envia clienteId e o paciente filtra a unidade pelo cliente da ficha", () => {
  assert.equal(pacienteEdicao.includes("corpoComCliente"), false);
  assert.equal(profissionalEdicao.includes("corpoComCliente"), false);
  assert.equal(unidadeEdicao.includes("clienteId"), false);
  assert.ok(pacienteEdicao.includes("unidadesDoCliente"));
  assert.ok(pacienteEdicao.includes("clienteId"));
  assert.ok(pacienteEdicao.includes("atualizarPaciente"));
  assert.ok(profissionalEdicao.includes("atualizarProfissional"));
});

const menu = readFileSync("apps/gestao/app/cadastros/pacientes/shell-administracao.tsx", "utf8");
const clientesLista = readFileSync("apps/gestao/app/cadastros/clientes/page.tsx", "utf8");
const clientesNovo = readFileSync("apps/gestao/app/cadastros/clientes/novo/page.tsx", "utf8");
const clientesFicha = readFileSync("apps/gestao/app/cadastros/clientes/[id]/page.tsx", "utf8");

test("o menu do admin tem Clientes com Lista e Novo", () => {
  assert.ok(menu.includes('label: "Clientes"'));
  assert.ok(menu.includes('lista: "/cadastros/clientes"'));
  assert.ok(menu.includes('novo: "/cadastros/clientes/novo"'));
  assert.ok(menu.includes("Lista"));
  assert.ok(menu.includes("Novo"));
});

test("as telas de cliente listam, criam e editam com foto autenticada", () => {
  assert.ok(clientesLista.includes("listarClientes"));
  assert.ok(clientesLista.includes("baixarFotoCliente"));
  assert.ok(clientesLista.includes("/cadastros/clientes/novo"));
  assert.ok(clientesNovo.includes("criarCliente"));
  assert.ok(clientesNovo.includes('formulario.set("imagem"'));
  assert.ok(clientesFicha.includes("obterCliente"));
  assert.ok(clientesFicha.includes("alterarCliente"));
  assert.ok(clientesFicha.includes("baixarFotoCliente"));
  assert.ok(clientesFicha.includes('formulario.set("imagem"'));
});

const pacientesLista = readFileSync("apps/gestao/app/cadastros/pacientes/page.tsx", "utf8");
const profissionaisLista = readFileSync("apps/gestao/app/cadastros/profissionais/page.tsx", "utf8");
const unidadesLista = readFileSync("apps/gestao/app/cadastros/unidades/page.tsx", "utf8");
const campanhasLista = readFileSync("apps/gestao/app/cadastros/campanhas/page.tsx", "utf8");
const componenteCampanhas = readFileSync("apps/gestao/components/lista-campanhas.tsx", "utf8");
const credencial = readFileSync("apps/gestao/app/cadastros/profissionais/credencial.ts", "utf8");
const sessao = readFileSync("apps/gestao/app/cadastros/profissionais/sessao.ts", "utf8");
const entrarForm = readFileSync("apps/gestao/app/(publico)/entrar/formulario.tsx", "utf8");
const textosPublico = readFileSync("apps/gestao/app/(publico)/textos.ts", "utf8");

test("a tela da senha temporária do profissional aponta a estação e não manda para /entrar/esqueci", () => {
  assert.ok(profissionalNovo.includes("http://localhost:3012/entrar"));
  assert.ok(!profissionalNovo.includes("/entrar/esqueci"));
  assert.ok(profissionalNovo.includes("No primeiro acesso, a estação pede uma senha nova."));
});

test("o menu do gestor aponta para o próprio cliente sem Novo", () => {
  assert.ok(menu.includes("garantirUsuarioDaSessao"));
  assert.ok(menu.includes('const ehAdmin = usuario?.perfil === "admin"'));
  assert.ok(menu.includes("/cadastros/clientes/${usuario.clienteId}"));
  const ramoGestor = menu.slice(menu.indexOf('if (grupo.id === "cli" && !ehAdmin)'), menu.indexOf("const expandido = aberto === grupo.id;"));
  assert.ok(ramoGestor.includes("href={hrefClienteGestor}"));
  assert.equal(ramoGestor.includes("Novo"), false);
});

test("a ficha do cliente é só-leitura para gestor, sem salvar nem troca de foto", () => {
  assert.ok(clientesFicha.includes("garantirUsuarioDaSessao"));
  assert.ok(clientesFicha.includes("Promise.all(["));
  assert.ok(clientesFicha.includes('const somenteLeitura = usuario?.perfil !== "admin"'));
  const inicioLeitura = clientesFicha.indexOf("if (somenteLeitura)");
  const inicioForm = clientesFicha.indexOf("<form");
  assert.notEqual(inicioLeitura, -1);
  assert.notEqual(inicioForm, -1);
  assert.ok(inicioLeitura < inicioForm);
  const blocoLeitura = clientesFicha.slice(inicioLeitura, inicioForm);
  assert.equal(blocoLeitura.includes("Salvar alterações"), false);
  assert.equal(blocoLeitura.includes('type="file"'), false);
});

test("select de cliente aparece só para admin nos quatro formulários e gestor vê suas unidades no paciente novo", () => {
  for (const fonte of [pacienteNovo, profissionalNovo, unidadeNovo, campanhaNovo]) {
    assert.ok(fonte.includes("garantirUsuarioDaSessao"));
    assert.ok(fonte.includes('usuario?.perfil === "admin"'));
    assert.ok(fonte.includes("if (!admin) return;"));
  }
  assert.ok(pacienteNovo.includes("ehAdmin ? unidadesDoCliente(unidades, clienteId) : unidades"));
  assert.ok(pacienteNovo.includes("clientes={ehAdmin ? clientes : undefined}"));
  assert.ok(profissionalNovo.includes("clientes={ehAdmin ? clientes : undefined}"));
  assert.ok(unidadeNovo.includes("{ehAdmin ? ("));
  assert.ok(campanhaNovo.includes("{ehAdmin ? ("));
});

test("lista e ficha de unidade carregam foto autenticada e revogam blob", () => {
  for (const fonte of [unidadesLista, unidadeEdicao]) {
    assert.ok(fonte.includes("baixarFotoUnidade"));
    assert.ok(fonte.includes("URL.createObjectURL"));
    assert.ok(fonte.includes("URL.revokeObjectURL"));
    assert.equal(fonte.includes("/foto"), false);
  }
});

test("listas de paciente, profissional, unidade e campanha mostram coluna Cliente para admin", () => {
  for (const fonte of [pacientesLista, profissionaisLista, unidadesLista, campanhasLista]) {
    assert.ok(fonte.includes("garantirUsuarioDaSessao"));
    assert.ok(fonte.includes('usuario?.perfil === "admin"'));
  }
  assert.ok(pacientesLista.includes("paciente.clienteNome"));
  assert.ok(profissionaisLista.includes("ficha.clienteNome"));
  assert.ok(unidadesLista.includes("unidade.clienteNome"));
  assert.ok(campanhasLista.includes("mostrarCliente={ehAdmin}"));
  assert.ok(componenteCampanhas.includes('cliente: "Cliente"'));
  assert.ok(componenteCampanhas.includes("campanha.clienteNome"));
});

test("login aceita gestao_unidade, chama /eu antes de validar, trata UPDATE_PASSWORD e remove link Esqueci a senha", () => {
  assert.ok(credencial.includes('json.papel !== "gestao" && json.papel !== "gestao_unidade"'));
  const idxEu = credencial.indexOf("/eu");
  const idxValidar = credencial.indexOf("/v1/auth/validar");
  assert.notEqual(idxEu, -1);
  assert.notEqual(idxValidar, -1);
  assert.ok(idxEu < idxValidar);
  assert.ok(credencial.includes("esquecerToken()"));
  assert.ok(credencial.includes('acoesRequeridas.includes("UPDATE_PASSWORD") ? "primeira-senha" : "ok"'));
  assert.ok(sessao.includes("perfil?: PerfilSessao"));
  assert.ok(sessao.includes("clienteId?: string | null"));
  assert.ok(sessao.includes("clienteNome?: string | null"));
  assert.ok(entrarForm.includes('if (resultado === "primeira-senha")'));
  assert.ok(entrarForm.includes('window.location.assign("/entrar/primeira-senha")'));
  assert.ok(entrarForm.includes("window.location.assign(entrar.destino)"));
  assert.equal(entrarForm.includes("/entrar/esqueci"), false);
  assert.equal(entrarForm.includes("urlEsqueciSenha"), false);
  assert.ok(textosPublico.includes("Esqueceu a senha? Peça a redefinição a quem opera o sistema."));
});

const raizGestao = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let dirCredencial = "";
let modCredencial: {
  autenticar: (login: string, senha: string) => Promise<string>;
  garantirUsuarioDaSessao: () => Promise<{
    nome: string;
    email: string;
    papel: string;
    perfil?: string;
    clienteId?: string | null;
    clienteNome?: string | null;
  } | null>;
  trocarPrimeiraSenha: (senhaNova: string) => Promise<{ ok: boolean; mensagem?: string }>;
};
let modSessao: {
  lerToken: () => string | null;
  lerUsuario: () => {
    nome: string;
    email: string;
    papel: string;
    perfil?: string;
    clienteId?: string | null;
    clienteNome?: string | null;
  } | null;
  esquecerToken: () => void;
};

function criarStorageMemoria() {
  const mapa = new Map<string, string>();
  return {
    getItem(chave: string) {
      return mapa.get(chave) ?? null;
    },
    setItem(chave: string, valor: string) {
      mapa.set(chave, valor);
    },
    removeItem(chave: string) {
      mapa.delete(chave);
    },
    clear() {
      mapa.clear();
    },
  };
}

function respostaJson(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/json" },
  });
}

before(async () => {
  dirCredencial = path.join(raizGestao, `.clientes-test-${process.pid}`);
  rmSync(dirCredencial, { recursive: true, force: true });
  const tsc = path.join(raizGestao, "node_modules/typescript/bin/tsc");
  execFileSync(
    process.execPath,
    [
      tsc,
      "--module",
      "commonjs",
      "--target",
      "es2022",
      "--moduleResolution",
      "node",
      "--esModuleInterop",
      "--skipLibCheck",
      "--outDir",
      dirCredencial,
      path.join(raizGestao, "app/cadastros/profissionais/sessao.ts"),
      path.join(raizGestao, "app/cadastros/profissionais/credencial.ts"),
    ],
    { cwd: raizGestao, stdio: "pipe" },
  );
  const c = await import(pathToFileURL(path.join(dirCredencial, "credencial.js")).href);
  const s = await import(pathToFileURL(path.join(dirCredencial, "sessao.js")).href);
  modCredencial = c.default ?? c;
  modSessao = s.default ?? s;
});

after(() => {
  if (dirCredencial) rmSync(dirCredencial, { recursive: true, force: true });
});

test("autenticar aceita gestao_unidade, chama /eu antes de validar, trata UPDATE_PASSWORD e primeiro login admin", async () => {
  const fetchOriginal = globalThis.fetch;
  const storageOriginal = (globalThis as unknown as { sessionStorage?: unknown }).sessionStorage;
  const storage = criarStorageMemoria();
  (globalThis as unknown as { sessionStorage: unknown }).sessionStorage = storage;

  try {
    // 1) gestao_unidade sem UPDATE_PASSWORD: /eu antes de /v1/auth/validar
    const chamadas: string[] = [];
    globalThis.fetch = (async (input: string | URL) => {
      const u = String(input);
      chamadas.push(u);
      if (u.endsWith("/v1/sessoes")) {
        return respostaJson(200, {
          token: "tok-gestor",
          papel: "gestao_unidade",
          nome: "Gestor B",
          email: "gestor.b@teste.local",
        });
      }
      if (u.endsWith("/eu")) {
        return respostaJson(200, {
          email: "gestor.b@teste.local",
          papel: "gestao_unidade",
          tipo: "gestor",
          situacao: "ativo",
        });
      }
      if (u.endsWith("/v1/auth/validar")) {
        return respostaJson(200, {
          perfil: "gestor",
          situacao: "ativo",
          acoesRequeridas: [],
          clienteId: "cli-b",
          clienteNome: "Cliente Beta",
        });
      }
      return respostaJson(404, {});
    }) as typeof fetch;

    const r1 = await modCredencial.autenticar("gestor.b@teste.local", "SenhaForte123!");
    assert.equal(r1, "ok");
    assert.equal(chamadas.length, 3);
    assert.ok(chamadas[1]!.endsWith("/eu"));
    assert.ok(chamadas[2]!.endsWith("/v1/auth/validar"));
    assert.equal(modSessao.lerToken(), "tok-gestor");
    assert.deepEqual(modSessao.lerUsuario(), {
      nome: "Gestor B",
      email: "gestor.b@teste.local",
      papel: "gestao_unidade",
      tipo: "gestor",
      situacao: "ativo",
      perfil: "gestor",
      clienteId: "cli-b",
      clienteNome: "Cliente Beta",
    });

    // 2) UPDATE_PASSWORD mantém token e devolve "primeira-senha"
    storage.clear();
    globalThis.fetch = (async (input: string | URL) => {
      const u = String(input);
      if (u.endsWith("/v1/sessoes")) {
        return respostaJson(200, {
          token: "tok-temp",
          papel: "gestao_unidade",
          nome: "Gestor Novo",
          email: "novo@teste.local",
        });
      }
      if (u.endsWith("/eu")) {
        return respostaJson(200, {
          email: "novo@teste.local",
          papel: "gestao_unidade",
          tipo: "gestor",
          situacao: "ativo",
        });
      }
      return respostaJson(200, {
        perfil: "gestor",
        situacao: "ativo",
        acoesRequeridas: ["UPDATE_PASSWORD"],
        clienteId: "cli-b",
        clienteNome: "Cliente Beta",
      });
    }) as typeof fetch;

    const r2 = await modCredencial.autenticar("novo@teste.local", "Temp123456789012");
    assert.equal(r2, "primeira-senha");
    assert.equal(modSessao.lerToken(), "tok-temp");

    // 3) Primeiro login de admin sem linha local prévia: /eu cria admin e só depois validar passa
    storage.clear();
    let adminCriadoPeloEu = false;
    globalThis.fetch = (async (input: string | URL) => {
      const u = String(input);
      if (u.endsWith("/v1/sessoes")) {
        return respostaJson(200, {
          token: "tok-admin",
          papel: "gestao",
          nome: "Admin",
          email: "admin@teste.local",
        });
      }
      if (u.endsWith("/eu")) {
        adminCriadoPeloEu = true;
        return respostaJson(200, {
          email: "admin@teste.local",
          papel: "gestao",
          tipo: "administrador",
          situacao: "ativo",
        });
      }
      if (!adminCriadoPeloEu) return respostaJson(401, { mensagem: "Sessão inválida." });
      return respostaJson(200, {
        perfil: "admin",
        situacao: "ativo",
        acoesRequeridas: [],
        clienteId: null,
        clienteNome: null,
      });
    }) as typeof fetch;

    const r3 = await modCredencial.autenticar("admin@teste.local", "AdminForte123!");
    assert.equal(r3, "ok");
    assert.equal(modSessao.lerUsuario()?.perfil, "admin");
    assert.equal(modSessao.lerUsuario()?.clienteId, null);

    // 4) Perfil não-gestão ou situacao convite_pendente falha e apaga token
    for (const payloadValidar of [
      { perfil: "profissional", situacao: "ativo", acoesRequeridas: [], clienteId: null, clienteNome: null },
      { perfil: "gestor", situacao: "convite_pendente", acoesRequeridas: ["UPDATE_PASSWORD"], clienteId: "cli-b", clienteNome: "B" },
    ]) {
      storage.clear();
      globalThis.fetch = (async (input: string | URL) => {
        const u = String(input);
        if (u.endsWith("/v1/sessoes")) {
          return respostaJson(200, {
            token: "tok-invalido",
            papel: "gestao_unidade",
            nome: "Teste",
            email: "x@teste.local",
          });
        }
        if (u.endsWith("/eu")) {
          return respostaJson(200, {
            email: "x@teste.local",
            papel: "gestao_unidade",
            tipo: "gestor",
            situacao: payloadValidar.situacao,
          });
        }
        return respostaJson(200, payloadValidar);
      }) as typeof fetch;
      const rInvalido = await modCredencial.autenticar("x@teste.local", "Senha12345!");
      assert.equal(rInvalido, "erro");
      assert.equal(modSessao.lerToken(), null);
    }

    // 5) garantirUsuarioDaSessao recarrega /eu + validar quando sessão antiga não tem perfil
    storage.clear();
    storage.setItem("todasaude.gestao.token", "tok-antigo");
    storage.setItem(
      "todasaude.gestao.usuario",
      JSON.stringify({ nome: "Antigo", email: "antigo@teste.local", papel: "gestao", tipo: "administrador", situacao: "ativo" }),
    );
    globalThis.fetch = (async (input: string | URL) => {
      const u = String(input);
      if (u.endsWith("/eu")) {
        return respostaJson(200, { email: "antigo@teste.local", papel: "gestao", tipo: "administrador", situacao: "ativo" });
      }
      return respostaJson(200, { perfil: "admin", situacao: "ativo", acoesRequeridas: [], clienteId: null, clienteNome: null });
    }) as typeof fetch;
    const hidratado = await modCredencial.garantirUsuarioDaSessao();
    assert.equal(hidratado?.perfil, "admin");
    assert.equal(modSessao.lerUsuario()?.perfil, "admin");

    // 6) trocarPrimeiraSenha propaga 400 senha_repetida, frase de 502 e 200 ok
    globalThis.fetch = (async () =>
      respostaJson(400, { mensagem: "A senha nova precisa ser diferente da temporária." })) as typeof fetch;
    assert.deepEqual(await modCredencial.trocarPrimeiraSenha("Temp1234!"), {
      ok: false,
      mensagem: "A senha nova precisa ser diferente da temporária.",
    });

    globalThis.fetch = (async () => respostaJson(502, { mensagem: "erro interno" })) as typeof fetch;
    assert.deepEqual(await modCredencial.trocarPrimeiraSenha("Nova1234!"), {
      ok: false,
      mensagem: "Não foi possível atualizar a senha. Tente entrar com a senha nova.",
    });

    globalThis.fetch = (async () => respostaJson(200, { ok: true })) as typeof fetch;
    assert.deepEqual(await modCredencial.trocarPrimeiraSenha("Nova1234!"), { ok: true });
  } finally {
    globalThis.fetch = fetchOriginal;
    if (storageOriginal === undefined) {
      delete (globalThis as unknown as { sessionStorage?: unknown }).sessionStorage;
    } else {
      (globalThis as unknown as { sessionStorage: unknown }).sessionStorage = storageOriginal;
    }
  }
});
