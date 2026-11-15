import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { GerirCategorias } from './aplicacao/casos-de-uso/gerir-categorias.caso-de-uso';
import { ObterCardapioPainel } from './aplicacao/casos-de-uso/obter-cardapio-painel.caso-de-uso';
import {
  REPOSITORIO_CATEGORIAS,
  type RepositorioCategorias,
} from './aplicacao/portas/repositorio-categorias.porta';
import { CardapioControlador } from './infraestrutura/entrada/cardapio.controlador';
import { CategoriasControlador } from './infraestrutura/entrada/categorias.controlador';
import {
  categoriasEsquema,
  MODELO_CATEGORIAS,
} from './infraestrutura/saida/categorias.esquema';
import { RepositorioCategoriasMongodb } from './infraestrutura/saida/repositorio-categorias.mongodb';

/** Cardápio do painel (RF08): categorias na fatia B7; grupos de opções e produtos em B8 e B9. */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MODELO_CATEGORIAS, schema: categoriasEsquema },
    ]),
  ],
  controllers: [CardapioControlador, CategoriasControlador],
  providers: [
    provedorRepositorio(
      REPOSITORIO_CATEGORIAS,
      MODELO_CATEGORIAS,
      RepositorioCategoriasMongodb,
    ),
    ...[GerirCategorias, ObterCardapioPainel].map((CasoDeUso) => ({
      provide: CasoDeUso,
      inject: [REPOSITORIO_CATEGORIAS],
      useFactory: (repositorio: RepositorioCategorias) =>
        new CasoDeUso(repositorio),
    })),
  ],
})
export class CardapioModule {}
