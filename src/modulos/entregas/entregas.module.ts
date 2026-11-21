import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { GerirZonasEntrega } from './aplicacao/casos-de-uso/gerir-zonas-entrega.caso-de-uso';
import {
  REPOSITORIO_ZONAS_ENTREGA,
  type RepositorioZonasEntrega,
} from './aplicacao/portas/repositorio-zonas-entrega.porta';
import { ZONAS_ENTREGA } from './aplicacao/portas/zonas-entrega.porta';
import { ZonasEntregaControlador } from './infraestrutura/entrada/zonas-entrega.controlador';
import { RepositorioZonasEntregaMongodb } from './infraestrutura/saida/repositorio-zonas-entrega.mongodb';
import {
  MODELO_ZONAS_ENTREGA,
  zonasEntregaEsquema,
} from './infraestrutura/saida/zonas-entrega.esquema';

/**
 * Entregas: zonas de entrega do painel (fatia B14, RF11) e a porta ZONAS_ENTREGA, que acha a zona
 * do endereço de um pedido (ARQUITETURA-BACKEND.md, seção 2.6).
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MODELO_ZONAS_ENTREGA, schema: zonasEntregaEsquema },
    ]),
  ],
  controllers: [ZonasEntregaControlador],
  providers: [
    provedorRepositorio(
      REPOSITORIO_ZONAS_ENTREGA,
      MODELO_ZONAS_ENTREGA,
      RepositorioZonasEntregaMongodb,
    ),
    {
      provide: GerirZonasEntrega,
      inject: [REPOSITORIO_ZONAS_ENTREGA],
      useFactory: (repositorio: RepositorioZonasEntrega) =>
        new GerirZonasEntrega(repositorio),
    },
    { provide: ZONAS_ENTREGA, useExisting: GerirZonasEntrega },
  ],
  exports: [ZONAS_ENTREGA],
})
export class EntregasModule {}
