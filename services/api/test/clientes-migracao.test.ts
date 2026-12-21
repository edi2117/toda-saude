import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { criarPool } from "../src/db/pool.ts";
import { migrar, registrada } from "../src/db/migrate.ts";
import { abrirBancoDescartavel, urlDoServidor } from "./banco-descartavel.ts";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SEMENTE = "95c1e000-0000-4000-8000-000000000095";
const PADRAO = /^\d{3}_[a-z0-9_]+\.sql$/;

function montarCwd(com010: boolean): string {
  const base = mkdtempSync(path.join(tmpdir(), "cliente-migrar-"));
  const dirDb = path.join(base, "db");
  const dirMigrations = path.join(base, "migrations");
  const dirCadastros = path.join(base, "cadastros");
  mkdirSync(dirDb, { recursive: true });
  mkdirSync(dirMigrations, { recursive: true });
  mkdirSync(dirCadastros, { recursive: true });
  copyFileSync(
    path.join(raiz, "services/api/migrations/001_cadastro_acesso.sql"),
    path.join(dirMigrations, "001_cadastro_acesso.sql"),
  );
  copyFileSync(
    path.join(raiz, "cadastros/cbo-cabergs-tiss-2021.csv"),
    path.join(dirCadastros, "cbo-cabergs-tiss-2021.csv"),
  );
  for (const nome of readdirSync(path.join(raiz, "services/api/db"))) {
    if (!PADRAO.test(nome)) continue;
    if (!com010 && nome.startsWith("010_")) continue;
    copyFileSync(path.join(raiz, "services/api/db", nome), path.join(dirDb, nome));
  }
  return base;
}

async function inserirUnidade(pool: ReturnType<typeof criarPool>, id: string): Promise<void> {
  await pool.query(
    `insert into unidade (
       id, nome, endereco, telefone, email, horario_de_funcionamento
     ) values ($1, 'Unidade teste', 'Rua 1', '11999999999', $2, '8h às 17h')`,
    [id, `${id.slice(0, 8)}@todasaude.local`],
  );
}

async function inserirPaciente(
  pool: ReturnType<typeof criarPool>,
  id: string,
  unidadeId: string,
  sufixo: string,
): Promise<void> {
  await pool.query(
    `insert into paciente (
       id, nome, nascimento, cpf, telefone, email,
       logradouro, numero, bairro, municipio, origem, situacao, unidade_id
     ) values (
       $1, 'Paciente teste', '1990-01-15', $2, '11988887777', $3,
       'Rua 2', '10', 'Centro', 'São Paulo', 'equipe', 'ativo', $4
     )`,
    [id, `3905334470${sufixo}`.slice(0, 11), `paciente-${sufixo}@todasaude.local`, unidadeId],
  );
}

test("a 010 cria a semente, liga o dado e o down só passa com gestor bloqueado", async () => {
  const vivo = criarPool(urlDoServidor());
  const antes = await vivo.query(
    "select nome from schema_migracao where nome = '010_cliente.sql'",
  );
  const unidadesVivas = await vivo.query("select count(*)::int as n from unidade");
  const sufixo = randomUUID().slice(0, 8);
  const bancos = await Promise.all([
    abrirBancoDescartavel("todasaude_m95_", sufixo),
    abrirBancoDescartavel("todasaude_m95b_", sufixo),
    abrirBancoDescartavel("todasaude_m95c_", sufixo),
    abrirBancoDescartavel("todasaude_m95d_", sufixo),
  ]);
  const [primeiro, segundo, terceiro, quarto] = bancos;
  const cwdSem010 = montarCwd(false);
  const down = readFileSync(path.join(raiz, "services/api/db/010_cliente.down.sql"), "utf8");

  try {
    const pool = criarPool(primeiro.url);
    try {
      await migrar(pool, cwdSem010);
      const perfilAntes = await pool.query(
        `select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'usuario' and column_name = 'perfil'`,
      );
      assert.equal(perfilAntes.rowCount, 0);
      const check = await pool.query(
        "select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'usuario_tipo_check'",
      );
      assert.match(String(check.rows[0].def), /administrador/);
      assert.doesNotMatch(String(check.rows[0].def), /gestor/);

      await pool.query("alter table usuario drop constraint usuario_tipo_check");
      await pool.query(
        `alter table usuario add constraint usuario_tipo_check
         check (tipo in ('cidadao', 'profissional', 'administrador', 'gestor'))`,
      );
      const gestorId = randomUUID();
      const unidadeId = randomUUID();
      const pacienteId = randomUUID();
      await pool.query(
        `insert into usuario (id, conta_id, email, nome, tipo, situacao)
         values ($1, $2, 'gestor-m95@todasaude.local', 'Gestor teste', 'gestor', 'ativo')`,
        [gestorId, `conta-${gestorId}`],
      );
      await inserirUnidade(pool, unidadeId);
      await inserirPaciente(pool, pacienteId, unidadeId, "1");

      copyFileSync(
        path.join(raiz, "services/api/db/010_cliente.sql"),
        path.join(cwdSem010, "db/010_cliente.sql"),
      );
      await migrar(pool, cwdSem010);

      const gestor = await pool.query(
        "select perfil, cliente_id, situacao from usuario where id = $1",
        [gestorId],
      );
      assert.equal(gestor.rows[0].perfil, "gestor");
      assert.equal(gestor.rows[0].cliente_id, SEMENTE);
      assert.equal(gestor.rows[0].situacao, "ativo");
      const pontas = await pool.query(
        `select p.unidade_id, p.cliente_id as paciente_cliente, u.cliente_id as unidade_cliente
         from paciente p join unidade u on u.id = p.unidade_id
         where p.id = $1`,
        [pacienteId],
      );
      assert.equal(pontas.rows[0].unidade_id, unidadeId);
      assert.equal(pontas.rows[0].paciente_cliente, SEMENTE);
      assert.equal(pontas.rows[0].unidade_cliente, SEMENTE);
      assert.equal(await registrada(pool, "008_usuario_perfil.sql"), true);
      assert.equal(await registrada(pool, "010_cliente.sql"), true);
      const linhas010 = await pool.query(
        "select count(*)::int as n from schema_migracao where nome = '010_cliente.sql'",
      );
      assert.equal(linhas010.rows[0].n, 1);
      await migrar(pool, cwdSem010);
      const semente = await pool.query(
        "select nome, tipo, endereco, telefone, email, foto_chave from cliente where id = $1",
        [SEMENTE],
      );
      assert.equal(semente.rows[0].nome, "Município de São Paulo");
      assert.equal(semente.rows[0].tipo, "municipio");
      assert.equal(semente.rows[0].endereco, null);
      assert.equal(semente.rows[0].telefone, null);
      assert.equal(semente.rows[0].email, null);
      assert.equal(semente.rows[0].foto_chave, null);
      const semCliente = await pool.query(
        `select
           (select count(*)::int from usuario where perfil <> 'admin' and cliente_id is null) as usuarios,
           (select count(*)::int from paciente where cliente_id is null) as pacientes,
           (select count(*)::int from profissional where cliente_id is null) as profissionais,
           (select count(*)::int from unidade where cliente_id is null) as unidades,
           (select count(*)::int from campanha where cliente_id is null) as campanhas`,
      );
      assert.deepEqual(semCliente.rows[0], {
        usuarios: 0,
        pacientes: 0,
        profissionais: 0,
        unidades: 0,
        campanhas: 0,
      });

      const clienteDown = await pool.connect();
      try {
        await clienteDown.query("begin");
        await assert.rejects(() => clienteDown.query(down));
        await clienteDown.query("rollback");
      } finally {
        clienteDown.release();
      }
      assert.equal(await registrada(pool, "010_cliente.sql"), true);

      await pool.query("update usuario set situacao = 'bloqueado' where id = $1", [gestorId]);
      await pool.query(
        `insert into auditoria (id, quando, autor_id, ficha, ficha_id, acao)
         values ($1, now(), null, 'cliente', $2, 'editar')`,
        [randomUUID(), SEMENTE],
      );
      const aplicaDown = await pool.connect();
      try {
        await aplicaDown.query("begin");
        await aplicaDown.query(down);
        await aplicaDown.query("commit");
      } catch (erro) {
        await aplicaDown.query("rollback");
        throw erro;
      } finally {
        aplicaDown.release();
      }
      const tabela = await pool.query("select to_regclass('public.cliente') as t");
      assert.equal(tabela.rows[0].t, null);
      const coluna = await pool.query(
        `select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'usuario' and column_name = 'cliente_id'`,
      );
      assert.equal(coluna.rowCount, 0);
      const perfilNulo = await pool.query(
        `select is_nullable from information_schema.columns
         where table_schema = 'public' and table_name = 'usuario' and column_name = 'perfil'`,
      );
      assert.equal(perfilNulo.rows[0].is_nullable, "YES");
      assert.equal(await registrada(pool, "010_cliente.sql"), false);
      const semPerfil = randomUUID();
      await pool.query(
        `insert into usuario (id, conta_id, email, nome, tipo, situacao)
         values ($1, $2, 'sem-perfil@todasaude.local', 'Sem perfil', 'cidadao', 'ativo')`,
        [semPerfil, `conta-${semPerfil}`],
      );
      const gravado = await pool.query("select perfil from usuario where id = $1", [semPerfil]);
      assert.equal(gravado.rows[0].perfil, null);
      await pool.query("delete from schema_migracao where nome = '010_cliente.sql'");
      await migrar(pool, cwdSem010);
      const preenchido = await pool.query("select perfil, cliente_id from usuario where id = $1", [semPerfil]);
      assert.equal(preenchido.rows[0].perfil, "paciente");
      assert.equal(preenchido.rows[0].cliente_id, SEMENTE);
      const obrigatorio = await pool.query(
        `select is_nullable from information_schema.columns
         where table_schema = 'public' and table_name = 'usuario' and column_name = 'perfil'`,
      );
      assert.equal(obrigatorio.rows[0].is_nullable, "NO");
      const auditoria = await pool.query(
        "select count(*)::int as n from auditoria where ficha = 'cliente'",
      );
      assert.equal(auditoria.rows[0].n, 1);

      const outroCliente = randomUUID();
      const outroGestor = randomUUID();
      const outraUnidade = randomUUID();
      const outroPaciente = randomUUID();
      await pool.query(
        `insert into cliente (id, nome, tipo) values ($1, 'Cliente dois', 'empresa')`,
        [outroCliente],
      );
      await pool.query(
        `insert into usuario (id, conta_id, email, nome, tipo, situacao, perfil, cliente_id)
         values ($1, $2, 'gestor-dois@todasaude.local', 'Gestor dois', 'gestor', 'bloqueado', 'gestor', $3)`,
        [outroGestor, `conta-${outroGestor}`, outroCliente],
      );
      await pool.query(
        `insert into unidade (
           id, nome, endereco, telefone, email, horario_de_funcionamento, cliente_id
         ) values ($1, 'Unidade dois', 'Rua 3', '11977776666', 'unidade-dois@todasaude.local', '8h às 17h', $2)`,
        [outraUnidade, outroCliente],
      );
      await pool.query(
        `insert into paciente (
           id, nome, nascimento, cpf, telefone, email,
           logradouro, numero, bairro, municipio, origem, situacao, unidade_id, cliente_id
         ) values (
           $1, 'Paciente dois', '1991-02-16', '39053344722', '11966665555', 'paciente-dois@todasaude.local',
           'Rua 4', '20', 'Centro', 'São Paulo', 'equipe', 'ativo', $2, $3
         )`,
        [outroPaciente, outraUnidade, outroCliente],
      );
      await pool.query(
        `update cliente
         set nome = 'Semente renomeada', endereco = 'Rua da semente', telefone = '1133334444', email = 'semente@todasaude.local'
         where id = $1`,
        [SEMENTE],
      );
      const vinculos = await pool.query(
        `select 'usuario' as tabela, id, cliente_id from usuario
         union all select 'paciente', id, cliente_id from paciente
         union all select 'profissional', id, cliente_id from profissional
         union all select 'unidade', id, cliente_id from unidade
         union all select 'campanha', id, cliente_id from campanha`,
      );
      const clientes = await pool.query(
        "select id, nome, tipo, endereco, telefone, email from cliente",
      );
      await pool.query(
        "update usuario set situacao = 'bloqueado' where perfil = 'gestor' and situacao <> 'bloqueado'",
      );
      const downDeNovo = await pool.connect();
      try {
        await downDeNovo.query("begin");
        await downDeNovo.query(down);
        await downDeNovo.query("commit");
      } catch (erro) {
        await downDeNovo.query("rollback");
        throw erro;
      } finally {
        downDeNovo.release();
      }
      await migrar(pool, cwdSem010);
      const restaurar = await pool.connect();
      try {
        await restaurar.query("begin");
        await restaurar.query("set constraints all deferred");
        for (const linha of clientes.rows) {
          if (linha.id === SEMENTE) continue;
          await restaurar.query(
            `insert into cliente (id, nome, tipo, endereco, telefone, email, foto_chave)
             values ($1, $2, $3, $4, $5, $6, null)`,
            [linha.id, linha.nome, linha.tipo, linha.endereco, linha.telefone, linha.email],
          );
        }
        const sementeExportada = clientes.rows.find((linha) => linha.id === SEMENTE);
        await restaurar.query(
          `update cliente set nome = $2, tipo = $3, endereco = $4, telefone = $5, email = $6 where id = $1`,
          [
            SEMENTE,
            sementeExportada.nome,
            sementeExportada.tipo,
            sementeExportada.endereco,
            sementeExportada.telefone,
            sementeExportada.email,
          ],
        );
        for (const linha of vinculos.rows) {
          await restaurar.query(`update ${linha.tabela} set cliente_id = $2 where id = $1`, [
            linha.id,
            linha.cliente_id,
          ]);
        }
        await restaurar.query("commit");
      } catch (erro) {
        await restaurar.query("rollback");
        throw erro;
      } finally {
        restaurar.release();
      }
      const sementeRestaurada = await pool.query(
        "select nome, endereco, telefone, email, foto_chave from cliente where id = $1",
        [SEMENTE],
      );
      assert.equal(sementeRestaurada.rows[0].nome, "Semente renomeada");
      assert.equal(sementeRestaurada.rows[0].endereco, "Rua da semente");
      assert.equal(sementeRestaurada.rows[0].telefone, "1133334444");
      assert.equal(sementeRestaurada.rows[0].email, "semente@todasaude.local");
      assert.equal(sementeRestaurada.rows[0].foto_chave, null);
      const deVolta = await pool.query(
        `select p.cliente_id as paciente, u.cliente_id as usuario, un.cliente_id as unidade
         from paciente p
         join usuario u on u.id = p.usuario_id
         join unidade un on un.id = p.unidade_id
         where p.id = $1`,
        [outroPaciente],
      );
      assert.equal(deVolta.rowCount, 0);
      const ligados = await pool.query(
        `select p.cliente_id as paciente, un.cliente_id as unidade, us.cliente_id as gestor
         from paciente p
         join unidade un on un.id = p.unidade_id
         join usuario us on us.id = $2
         where p.id = $1`,
        [outroPaciente, outroGestor],
      );
      assert.equal(ligados.rows[0].paciente, outroCliente);
      assert.equal(ligados.rows[0].unidade, outroCliente);
      assert.equal(ligados.rows[0].gestor, outroCliente);
      const cruzado = await pool.query(
        `select count(*)::int as n
         from paciente p
         join unidade u on u.id = p.unidade_id
         where u.cliente_id <> p.cliente_id`,
      );
      assert.equal(cruzado.rows[0].n, 0);

      const vinculos2 = await pool.query(
        `select 'usuario' as tabela, id, cliente_id from usuario
         union all select 'paciente', id, cliente_id from paciente
         union all select 'profissional', id, cliente_id from profissional
         union all select 'unidade', id, cliente_id from unidade
         union all select 'campanha', id, cliente_id from campanha`,
      );
      const clientes2 = await pool.query(
        "select id, nome, tipo, endereco, telefone, email from cliente",
      );
      await pool.query(
        "update usuario set situacao = 'bloqueado' where perfil = 'gestor' and situacao <> 'bloqueado'",
      );
      const downFinal = await pool.connect();
      try {
        await downFinal.query("begin");
        await downFinal.query(down);
        await downFinal.query("commit");
      } catch (erro) {
        await downFinal.query("rollback");
        throw erro;
      } finally {
        downFinal.release();
      }
      await migrar(pool, cwdSem010);
      const pacienteFora = randomUUID();
      await pool.query(
        `insert into paciente (
           id, nome, nascimento, cpf, telefone, email,
           logradouro, numero, bairro, municipio, origem, situacao, unidade_id, cliente_id
         ) values (
           $1, 'Paciente fora', '1992-03-17', '39053344733', '11955554444', 'paciente-fora@todasaude.local',
           'Rua 5', '30', 'Centro', 'São Paulo', 'equipe', 'ativo', $2, $3
         )`,
        [pacienteFora, outraUnidade, SEMENTE],
      );
      const falha = await pool.connect();
      try {
        await falha.query("begin");
        await falha.query("set constraints all deferred");
        for (const linha of clientes2.rows) {
          if (linha.id === SEMENTE) continue;
          await falha.query(
            `insert into cliente (id, nome, tipo, endereco, telefone, email, foto_chave)
             values ($1, $2, $3, $4, $5, $6, null)`,
            [linha.id, linha.nome, linha.tipo, linha.endereco, linha.telefone, linha.email],
          );
        }
        const semente2 = clientes2.rows.find((linha) => linha.id === SEMENTE);
        await falha.query(
          `update cliente set nome = $2, tipo = $3, endereco = $4, telefone = $5, email = $6 where id = $1`,
          [SEMENTE, semente2.nome, semente2.tipo, semente2.endereco, semente2.telefone, semente2.email],
        );
        for (const linha of vinculos2.rows) {
          await falha.query(`update ${linha.tabela} set cliente_id = $2 where id = $1`, [
            linha.id,
            linha.cliente_id,
          ]);
        }
        await assert.rejects(() => falha.query("commit"));
        await falha.query("rollback");
      } finally {
        falha.release();
      }
      const aindaSemente = await pool.query(
        `select p.cliente_id as paciente, u.cliente_id as unidade
         from paciente p join unidade u on u.id = p.unidade_id
         where p.id = $1`,
        [outroPaciente],
      );
      assert.equal(aindaSemente.rows[0].paciente, SEMENTE);
      assert.equal(aindaSemente.rows[0].unidade, SEMENTE);
      const gestores = await pool.query(
        "select count(*)::int as n from usuario where perfil = 'gestor' and situacao <> 'bloqueado'",
      );
      assert.equal(gestores.rows[0].n, 0);
    } finally {
      await pool.end();
    }

    const poolB = criarPool(segundo.url);
    try {
      await migrar(poolB, montarCwd(false));
      await poolB.query(
        `alter table usuario add column perfil text not null default 'paciente'
         check (perfil in ('paciente', 'profissional', 'admin', 'gestor'))`,
      );
      await poolB.query("alter table usuario alter column perfil drop default");
      await poolB.query("alter table usuario drop constraint usuario_tipo_check");
      await poolB.query(
        `alter table usuario add constraint usuario_tipo_check
         check (tipo in ('cidadao', 'profissional', 'administrador', 'gestor'))`,
      );
      const cwdB = montarCwd(true);
      try {
        await migrar(poolB, cwdB);
      } finally {
        rmSync(cwdB, { recursive: true, force: true });
      }
      assert.equal(await registrada(poolB, "008_usuario_perfil.sql"), true);
      assert.equal(await registrada(poolB, "010_cliente.sql"), true);
      const colunas = await poolB.query(
        `select column_name from information_schema.columns
         where table_schema = 'public' and table_name = 'usuario'
           and column_name in ('motivo_inativacao', 'inativado_em', 'inativado_por')`,
      );
      assert.equal(colunas.rowCount, 3);
    } finally {
      await poolB.end();
    }

    const poolC = criarPool(terceiro.url);
    try {
      const cwdC = montarCwd(false);
      try {
        await migrar(poolC, cwdC);
        await poolC.query("alter table usuario drop constraint usuario_tipo_check");
        const outro = randomUUID();
        await poolC.query(
          `insert into usuario (id, conta_id, email, nome, tipo, situacao)
           values ($1, $2, 'outro@todasaude.local', 'Outro', 'outro', 'ativo')`,
          [outro, `conta-${outro}`],
        );
        copyFileSync(
          path.join(raiz, "services/api/db/010_cliente.sql"),
          path.join(cwdC, "db/010_cliente.sql"),
        );
        await assert.rejects(() => migrar(poolC, cwdC));
        assert.equal(await registrada(poolC, "010_cliente.sql"), false);
      } finally {
        rmSync(cwdC, { recursive: true, force: true });
      }
    } finally {
      await poolC.end();
    }

    const poolD = criarPool(quarto.url);
    try {
      const cwdD = montarCwd(false);
      try {
        await migrar(poolD, cwdD);
        const unidadeOrfa = randomUUID();
        await inserirUnidade(poolD, unidadeOrfa);
        await poolD.query("delete from unidade where id = $1", [unidadeOrfa]);
        await inserirPaciente(poolD, randomUUID(), unidadeOrfa, "4");
        copyFileSync(
          path.join(raiz, "services/api/db/010_cliente.sql"),
          path.join(cwdD, "db/010_cliente.sql"),
        );
        await assert.rejects(
          () => migrar(poolD, cwdD),
          (erro: unknown) => String((erro as Error).message).includes("Paciente com unidade inexistente."),
        );
        assert.equal(await registrada(poolD, "010_cliente.sql"), false);
      } finally {
        rmSync(cwdD, { recursive: true, force: true });
      }
    } finally {
      await poolD.end();
    }
  } finally {
    rmSync(cwdSem010, { recursive: true, force: true });
    for (const banco of bancos) await banco.apagar();
    const depois = await vivo.query(
      "select nome from schema_migracao where nome = '010_cliente.sql'",
    );
    const unidadesDepois = await vivo.query("select count(*)::int as n from unidade");
    assert.equal(depois.rowCount, antes.rowCount);
    assert.equal(unidadesDepois.rows[0].n, unidadesVivas.rows[0].n);
    await vivo.end();
  }
});

test("o migrador ignora o down da 010", async () => {
  assert.equal(existsSync(path.join(raiz, "services/api/db/010_cliente.down.sql")), true);
  assert.equal(PADRAO.test("010_cliente.down.sql"), false);
  const banco = await abrirBancoDescartavel("todasaude_m95e_");
  const cwd = montarCwd(true);
  const pool = criarPool(banco.url);
  try {
    copyFileSync(
      path.join(raiz, "services/api/db/010_cliente.down.sql"),
      path.join(cwd, "db/010_cliente.down.sql"),
    );
    await migrar(pool, cwd);
    assert.equal(await registrada(pool, "010_cliente.sql"), true);
    const tabela = await pool.query("select to_regclass('public.cliente') as t");
    assert.equal(tabela.rows[0].t, "cliente");
  } finally {
    await pool.end();
    rmSync(cwd, { recursive: true, force: true });
    await banco.apagar();
  }
});
