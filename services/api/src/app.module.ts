import { type DynamicModule, Module } from "@nestjs/common";
import type { Pool } from "pg";
import { POOL, PORTAS, type PortasAutenticacao } from "./auth/portas.ts";
import { EuController as CadastroEuController } from "./cadastro/eu.controller.ts";
import { ARQUIVOS_CAMPANHA, type PortasArquivo } from "./campanhas/arquivos.ts";
import { CampanhasController } from "./campanhas/campanhas.controller.ts";
import { ARQUIVOS_CLIENTE, type PortasArquivo as PortasArquivoCliente } from "./clientes/clientes.arquivos.ts";
import { ClientesController } from "./clientes/clientes.controller.ts";
import { ARQUIVOS_UNIDADE } from "./unidades/unidade.arquivos.ts";
import { UnidadeController } from "./unidades/unidade.controller.ts";
import { EuController } from "./eu.controller.ts";
import { HealthController } from "./health.controller.ts";
import { ARQUIVOS_PROFISSIONAL, type PortasArquivo as PortasArquivoProfissional } from "./profissionais/arquivos.ts";
import { CbosController } from "./profissionais/cbos.controller.ts";
import { ProfissionaisController } from "./profissionais/profissionais.controller.ts";
import { ARQUIVOS_PACIENTE, type PortasArquivo as PortasArquivoPaciente } from "./pacientes/paciente.arquivos.ts";
import { PacienteController } from "./pacientes/paciente.controller.ts";
import { SessaoController } from "./sessao/sessao.controller.ts";
import { RecuperacaoSenhaController } from "./senha/recuperacao.controller.ts";
import { GestaoSenhaController } from "./auth/gestao-senha.controller.ts";
import { AtendimentoSenhaController } from "./auth/atendimento-senha.controller.ts";
import { ValidarController } from "./auth/validar.controller.ts";
import { UsuariosController } from "./usuarios/usuarios.controller.ts";
import { AgendamentosController } from "./agendamentos/agendamentos.controller.ts";

@Module({})
export class AppModule {
  static register(opcoes: {
    pool: Pool;
    portas: PortasAutenticacao;
    arquivos: PortasArquivo;
    arquivosUnidade: PortasArquivo;
    arquivosProfissional: PortasArquivoProfissional;
    arquivosPaciente: PortasArquivoPaciente;
    arquivosCliente: PortasArquivoCliente;
  }): DynamicModule {
    return {
      module: AppModule,
      controllers: [
        HealthController,
        CbosController,
        ProfissionaisController,
        PacienteController,
        CampanhasController,
        ClientesController,
        UnidadeController,
        EuController,
        CadastroEuController,
        SessaoController,
        RecuperacaoSenhaController,
        ValidarController,
        GestaoSenhaController,
        AtendimentoSenhaController,
        UsuariosController,
        AgendamentosController,
      ],
      providers: [
        { provide: POOL, useValue: opcoes.pool },
        { provide: PORTAS, useValue: opcoes.portas },
        { provide: ARQUIVOS_CAMPANHA, useValue: opcoes.arquivos },
        { provide: ARQUIVOS_UNIDADE, useValue: opcoes.arquivosUnidade },
        { provide: ARQUIVOS_PROFISSIONAL, useValue: opcoes.arquivosProfissional },
        { provide: ARQUIVOS_PACIENTE, useValue: opcoes.arquivosPaciente },
        { provide: ARQUIVOS_CLIENTE, useValue: opcoes.arquivosCliente },
      ],
    };
  }
}
