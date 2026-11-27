import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { EditarEntregador } from './aplicacao/casos-de-uso/editar-entregador.caso-de-uso';
import { GerirEntregadores } from './aplicacao/casos-de-uso/gerir-entregadores.caso-de-uso';
import { ENTREGADORES_PARA_PEDIDO } from './aplicacao/portas/entregadores-para-pedido.porta';
import {
  REPOSITORIO_ENTREGADORES,
  type RepositorioEntregadores,
} from './aplicacao/portas/repositorio-entregadores.porta';
import { EntregadoresControlador } from './infraestrutura/entrada/entregadores.controlador';
import {
  MODELO_ENTREGADORES,
  entregadoresEsquema,
} from './infraestrutura/saida/entregadores.esquema';
import { RepositorioEntregadoresMongodb } from './infraestrutura/saida/repositorio-entregadores.mongodb';

/**
 * Entregadores: cadastro do painel (fatia B34, RF28) e a porta ENTREGADORES_PARA_PEDIDO, que o
 * despacho do módulo pedidos usará (ARQUITETURA-BACKEND.md, seção 2.8).
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MODELO_ENTREGADORES, schema: entregadoresEsquema },
    ]),
  ],
  controllers: [EntregadoresControlador],
  providers: [
    provedorRepositorio(
      REPOSITORIO_ENTREGADORES,
      MODELO_ENTREGADORES,
      RepositorioEntregadoresMongodb,
    ),
    {
      provide: GerirEntregadores,
      inject: [REPOSITORIO_ENTREGADORES],
      useFactory: (repositorio: RepositorioEntregadores) =>
        new GerirEntregadores(repositorio),
    },
    {
      provide: EditarEntregador,
      inject: [REPOSITORIO_ENTREGADORES],
      useFactory: (repositorio: RepositorioEntregadores) =>
        new EditarEntregador(repositorio),
    },
    { provide: ENTREGADORES_PARA_PEDIDO, useExisting: GerirEntregadores },
  ],
  exports: [ENTREGADORES_PARA_PEDIDO],
})
export class EntregadoresModule {}
