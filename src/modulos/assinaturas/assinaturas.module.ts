import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { GerirPlanos } from './aplicacao/casos-de-uso/gerir-planos.caso-de-uso';
import {
  REPOSITORIO_PLANOS,
  type RepositorioPlanos,
} from './aplicacao/portas/repositorio-planos.porta';
import { PlanosControlador } from './infraestrutura/entrada/planos.controlador';
import {
  MODELO_PLANOS,
  planosEsquema,
} from './infraestrutura/saida/planos.esquema';
import { RepositorioPlanosMongodb } from './infraestrutura/saida/repositorio-planos.mongodb';

/** Assinaturas do SaaS: por ora, os planos do Super Admin (fatia B45, RF31). */
@Module({
  imports: [
    MongooseModule.forFeature([{ name: MODELO_PLANOS, schema: planosEsquema }]),
  ],
  controllers: [PlanosControlador],
  providers: [
    provedorRepositorio(
      REPOSITORIO_PLANOS,
      MODELO_PLANOS,
      RepositorioPlanosMongodb,
    ),
    {
      provide: GerirPlanos,
      inject: [REPOSITORIO_PLANOS],
      useFactory: (repositorio: RepositorioPlanos) =>
        new GerirPlanos(repositorio),
    },
  ],
})
export class AssinaturasModule {}
