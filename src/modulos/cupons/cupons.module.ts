import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import {
  RESOLUCAO_TENANT,
  type ResolucaoTenant,
} from '../../compartilhado/tenant/resolucao-tenant.porta';
import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { GerirCupons } from './aplicacao/casos-de-uso/gerir-cupons.caso-de-uso';
import {
  REPOSITORIO_CUPONS,
  type RepositorioCupons,
} from './aplicacao/portas/repositorio-cupons.porta';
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
import { RepositorioCuponsMongodb } from './infraestrutura/saida/repositorio-cupons.mongodb';

/** Cupons: cadastro do painel (fatia B38, RF27) e validação no checkout (B39, RF18). A reserva do uso entra em B40. */
@Module({
  imports: [
    MongooseModule.forFeature([{ name: MODELO_CUPONS, schema: cuponsEsquema }]),
    LojasModule,
  ],
  controllers: [CuponsControlador, CuponsPublicoControlador],
  providers: [
    provedorRepositorio(
      REPOSITORIO_CUPONS,
      MODELO_CUPONS,
      RepositorioCuponsMongodb,
    ),
    {
      provide: CUPONS_PARA_PEDIDO,
      inject: [REPOSITORIO_CUPONS],
      useFactory: (repositorio: RepositorioCupons) =>
        new ServicoCuponsParaPedido(repositorio),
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
      inject: [REPOSITORIO_CUPONS],
      useFactory: (repositorio: RepositorioCupons) =>
        new GerirCupons(repositorio),
    },
  ],
  exports: [CUPONS_PARA_PEDIDO],
})
export class CuponsModule {}
