import { type DynamicModule, Module } from "@nestjs/common";
import type { Pool } from "pg";
import { POOL, PORTAS, type PortasKeycloak } from "./identidade/dominio/portas.ts";
import { EuController } from "./identidade/adaptadores/http/eu.controller.ts";
import { HealthController } from "./compartilhado/http/health.controller.ts";
import { CbosController } from "./profissionais/adaptadores/http/cbos.controller.ts";
import { ProfissionaisController } from "./profissionais/adaptadores/http/profissionais.controller.ts";

@Module({})
export class AppModule {
  static register(opcoes: { pool: Pool; portas: PortasKeycloak }): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, CbosController, ProfissionaisController, EuController],
      providers: [
        { provide: POOL, useValue: opcoes.pool },
        { provide: PORTAS, useValue: opcoes.portas },
      ],
    };
  }
}
