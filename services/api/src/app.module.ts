import { type DynamicModule, Module } from "@nestjs/common";
import type { Pool } from "pg";
import { POOL, PORTAS, type PortasAutenticacao } from "./auth/portas.ts";
import { EuController as CadastroEuController } from "./cadastro/eu.controller.ts";
import { ARQUIVOS_CAMPANHA, type PortasArquivo } from "./campanhas/arquivos.ts";
import { CampanhasController } from "./campanhas/campanhas.controller.ts";
import { EuController } from "./eu.controller.ts";
import { HealthController } from "./health.controller.ts";
import { CbosController } from "./profissionais/cbos.controller.ts";
import { ProfissionaisController } from "./profissionais/profissionais.controller.ts";
import { SessaoController } from "./sessao/sessao.controller.ts";

@Module({})
export class AppModule {
  static register(opcoes: {
    pool: Pool;
    portas: PortasAutenticacao;
    arquivos: PortasArquivo;
  }): DynamicModule {
    return {
      module: AppModule,
      controllers: [
        HealthController,
        CbosController,
        ProfissionaisController,
        CampanhasController,
        EuController,
        CadastroEuController,
        SessaoController,
      ],
      providers: [
        { provide: POOL, useValue: opcoes.pool },
        { provide: PORTAS, useValue: opcoes.portas },
        { provide: ARQUIVOS_CAMPANHA, useValue: opcoes.arquivos },
      ],
    };
  }
}
