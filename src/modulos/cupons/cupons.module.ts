import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import {
  RESOLUCAO_TENANT,
  type ResolucaoTenant,
} from '../../compartilhado/tenant/resolucao-tenant.porta';
import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import {
  UNIDADE_TRABALHO,
  type UnidadeTrabalho,
} from '../../compartilhado/banco/unidade-trabalho.porta';
import { GerirCupons } from './aplicacao/casos-de-uso/gerir-cupons.caso-de-uso';
import {
  REPOSITORIO_CUPONS,
  type RepositorioCupons,
} from './aplicacao/portas/repositorio-cupons.porta';
import {
  REPOSITORIO_USOS_CUPOM,
  type RepositorioUsosCupom,
} from './aplicacao/portas/repositorio-usos-cupom.porta';
import { ValidarCupom } from './aplicacao/casos-de-uso/validar-cupom.caso-de-uso';
import {
  CUPONS_PARA_PEDIDO,
  type CuponsParaPedido,
} from './aplicacao/portas/cupons-para-pedido.porta';
import { ServicoCuponsParaPedido } from './aplicacao/servico-cupons-para-pedido';
import { LojasModule } from '../lojas/lojas.module';
import { CuponsPublicoControlador } from './infraestrutura/entrada/cupons-publico.controlador';
import { CuponsControlador } from './infraestrutura/entrada/cupons.controlador';
import {
  MODELO_CUPONS,
  cuponsEsquema,
} from './infraestrutura/saida/cupons.esquema';
import { IndicesUsosCupomMongodb } from './infraestrutura/saida/indices-usos-cupom.mongodb';
import { RepositorioCuponsMongodb } from './infraestrutura/saida/repositorio-cupons.mongodb';
import { RepositorioUsosCupomMongodb } from './infraestrutura/saida/repositorio-usos-cupom.mongodb';
import {
  MODELO_USOS_CUPOM,
  usosCupomEsquema,
} from './infraestrutura/saida/usos-cupom.esquema';

/**
 * Cupons: cadastro do painel (fatia B38, RF27), validação no checkout (B39, RF18) e reserva e
 * devolução do uso pelos pedidos (B40, seção 11.29).
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MODELO_CUPONS, schema: cuponsEsquema },
      { name: MODELO_USOS_CUPOM, schema: usosCupomEsquema },
    ]),
    LojasModule,
  ],
  controllers: [CuponsControlador, CuponsPublicoControlador],
  providers: [
    IndicesUsosCupomMongodb,
    provedorRepositorio(
      REPOSITORIO_CUPONS,
      MODELO_CUPONS,
      RepositorioCuponsMongodb,
    ),
    provedorRepositorio(
      REPOSITORIO_USOS_CUPOM,
      MODELO_USOS_CUPOM,
      RepositorioUsosCupomMongodb,
    ),
    {
      provide: CUPONS_PARA_PEDIDO,
      inject: [REPOSITORIO_CUPONS, REPOSITORIO_USOS_CUPOM],
      useFactory: (
        repositorio: RepositorioCupons,
        usos: RepositorioUsosCupom,
      ) => new ServicoCuponsParaPedido(repositorio, usos),
    },
    {
      provide: ValidarCupom,
      inject: [RESOLUCAO_TENANT, CUPONS_PARA_PEDIDO, RELOGIO],
      useFactory: (
        lojas: ResolucaoTenant,
        cupons: CuponsParaPedido,
        relogio: Relogio,
      ) => new ValidarCupom(lojas, cupons, relogio),
    },
    {
      provide: GerirCupons,
      inject: [REPOSITORIO_CUPONS, REPOSITORIO_USOS_CUPOM, UNIDADE_TRABALHO],
      useFactory: (
        repositorio: RepositorioCupons,
        usos: RepositorioUsosCupom,
        unidade: UnidadeTrabalho,
      ) => new GerirCupons(repositorio, usos, unidade),
    },
  ],
  exports: [CUPONS_PARA_PEDIDO],
})
export class CuponsModule {}
