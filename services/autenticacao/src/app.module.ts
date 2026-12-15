import { type DynamicModule, Module } from "@nestjs/common";
import type { Dependencias } from "./portas/repositorios";
import { ContasController } from "./adaptadores/http/contas.controller";
import { HealthController } from "./adaptadores/http/health.controller";
import { CONFIG, DEPS, type Configuracao } from "./adaptadores/http/comum";
import { SessoesController } from "./adaptadores/http/sessoes.controller";

@Module({})
export class AppModule {
  static register(opcoes: { deps: Dependencias; config: Configuracao }): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, SessoesController, ContasController],
      providers: [
        { provide: DEPS, useValue: opcoes.deps },
        { provide: CONFIG, useValue: opcoes.config },
      ],
    };
  }
}
