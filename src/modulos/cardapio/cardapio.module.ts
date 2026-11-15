import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { GerirCategorias } from './aplicacao/casos-de-uso/gerir-categorias.caso-de-uso';
import { GerirGruposOpcoes } from './aplicacao/casos-de-uso/gerir-grupos-opcoes.caso-de-uso';
import { ObterCardapioPainel } from './aplicacao/casos-de-uso/obter-cardapio-painel.caso-de-uso';
import {
  REPOSITORIO_CATEGORIAS,
  type RepositorioCategorias,
} from './aplicacao/portas/repositorio-categorias.porta';
import {
  REPOSITORIO_GRUPOS_OPCOES,
  type RepositorioGruposOpcoes,
} from './aplicacao/portas/repositorio-grupos-opcoes.porta';
import { CardapioControlador } from './infraestrutura/entrada/cardapio.controlador';
import { CategoriasControlador } from './infraestrutura/entrada/categorias.controlador';
import { GruposOpcoesControlador } from './infraestrutura/entrada/grupos-opcoes.controlador';
import {
  categoriasEsquema,
  MODELO_CATEGORIAS,
} from './infraestrutura/saida/categorias.esquema';
import {
  gruposOpcoesEsquema,
  MODELO_GRUPOS_OPCOES,
} from './infraestrutura/saida/grupos-opcoes.esquema';
import { RepositorioCategoriasMongodb } from './infraestrutura/saida/repositorio-categorias.mongodb';
import { RepositorioGruposOpcoesMongodb } from './infraestrutura/saida/repositorio-grupos-opcoes.mongodb';

/** Cardápio do painel (RF08): categorias (B7) e grupos de opções (B8); produtos em B9. */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MODELO_CATEGORIAS, schema: categoriasEsquema },
      { name: MODELO_GRUPOS_OPCOES, schema: gruposOpcoesEsquema },
    ]),
  ],
  controllers: [
    CardapioControlador,
    CategoriasControlador,
    GruposOpcoesControlador,
  ],
  providers: [
    provedorRepositorio(
      REPOSITORIO_CATEGORIAS,
      MODELO_CATEGORIAS,
      RepositorioCategoriasMongodb,
    ),
    provedorRepositorio(
      REPOSITORIO_GRUPOS_OPCOES,
      MODELO_GRUPOS_OPCOES,
      RepositorioGruposOpcoesMongodb,
    ),
    {
      provide: GerirCategorias,
      inject: [REPOSITORIO_CATEGORIAS],
      useFactory: (categorias: RepositorioCategorias) =>
        new GerirCategorias(categorias),
    },
    {
      provide: GerirGruposOpcoes,
      inject: [REPOSITORIO_GRUPOS_OPCOES],
      useFactory: (grupos: RepositorioGruposOpcoes) =>
        new GerirGruposOpcoes(grupos),
    },
    {
      provide: ObterCardapioPainel,
      inject: [REPOSITORIO_CATEGORIAS, REPOSITORIO_GRUPOS_OPCOES],
      useFactory: (
        categorias: RepositorioCategorias,
        grupos: RepositorioGruposOpcoes,
      ) => new ObterCardapioPainel(categorias, grupos),
    },
  ],
})
export class CardapioModule {}
