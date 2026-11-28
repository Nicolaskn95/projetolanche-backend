import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { GerirCupons } from './aplicacao/casos-de-uso/gerir-cupons.caso-de-uso';
import {
  REPOSITORIO_CUPONS,
  type RepositorioCupons,
} from './aplicacao/portas/repositorio-cupons.porta';
import { CuponsControlador } from './infraestrutura/entrada/cupons.controlador';
import {
  MODELO_CUPONS,
  cuponsEsquema,
} from './infraestrutura/saida/cupons.esquema';
import { RepositorioCuponsMongodb } from './infraestrutura/saida/repositorio-cupons.mongodb';

/** Cupons: cadastro do painel (fatia B38, RF27). A avaliação e a reserva do uso entram em B39 e B40. */
@Module({
  imports: [
    MongooseModule.forFeature([{ name: MODELO_CUPONS, schema: cuponsEsquema }]),
  ],
  controllers: [CuponsControlador],
  providers: [
    provedorRepositorio(
      REPOSITORIO_CUPONS,
      MODELO_CUPONS,
      RepositorioCuponsMongodb,
    ),
    {
      provide: GerirCupons,
      inject: [REPOSITORIO_CUPONS],
      useFactory: (repositorio: RepositorioCupons) =>
        new GerirCupons(repositorio),
    },
  ],
})
export class CuponsModule {}
