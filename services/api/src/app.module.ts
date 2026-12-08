import { Module } from "@nestjs/common";
import { EuController } from "./cadastro/eu.controller";
import { HealthController } from "./health.controller";
import { SessaoController } from "./sessao/sessao.controller";

@Module({
  controllers: [HealthController, SessaoController, EuController],
})
export class AppModule {}
