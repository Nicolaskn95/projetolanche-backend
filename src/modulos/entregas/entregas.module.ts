import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import {
  RESOLUCAO_TENANT,
  type ResolucaoTenant,
} from '../../compartilhado/tenant/resolucao-tenant.porta';
import {
  CONFIGURACAO_ENTREGA_LOJA,
  type ConfiguracaoEntregaLoja,
} from '../lojas/aplicacao/portas/configuracao-entrega-loja.porta';
import { LojasModule } from '../lojas/lojas.module';
import { ConsultaCepModule } from './consulta-cep.module';
import { ConfigurarEntrega } from './aplicacao/casos-de-uso/configurar-entrega.caso-de-uso';
import { EntregaPublica } from './aplicacao/casos-de-uso/entrega-publica.caso-de-uso';
import { GerirZonasEntrega } from './aplicacao/casos-de-uso/gerir-zonas-entrega.caso-de-uso';
import {
  CONSULTA_CEP,
  type ConsultaCep,
} from './aplicacao/portas/consulta-cep.porta';
import {
  REPOSITORIO_ZONAS_ENTREGA,
  type RepositorioZonasEntrega,
} from './aplicacao/portas/repositorio-zonas-entrega.porta';
import { ZONAS_ENTREGA } from './aplicacao/portas/zonas-entrega.porta';
import { ConfiguracaoEntregaControlador } from './infraestrutura/entrada/configuracao-entrega.controlador';
import { EntregaPublicaControlador } from './infraestrutura/entrada/entrega-publica.controlador';
import { ZonasEntregaControlador } from './infraestrutura/entrada/zonas-entrega.controlador';
import { RepositorioZonasEntregaMongodb } from './infraestrutura/saida/repositorio-zonas-entrega.mongodb';
import {
  MODELO_ZONAS_ENTREGA,
  zonasEntregaEsquema,
} from './infraestrutura/saida/zonas-entrega.esquema';

/**
 * Entregas (B82: modo, faixas e raio em `/api/painel/entrega`): zonas de entrega do painel (fatia B14, RF11), bairros atendidos e consulta de CEP do
 * cliente (fatia B15, RF16, RNF16) e a porta ZONAS_ENTREGA, que acha a zona do endereço de um
 * pedido (ARQUITETURA-BACKEND.md, seção 2.6).
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MODELO_ZONAS_ENTREGA, schema: zonasEntregaEsquema },
    ]),
    LojasModule,
    ConsultaCepModule,
  ],
  controllers: [
    ZonasEntregaControlador,
    EntregaPublicaControlador,
    ConfiguracaoEntregaControlador,
  ],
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
    {
      provide: EntregaPublica,
      inject: [
        RESOLUCAO_TENANT,
        REPOSITORIO_ZONAS_ENTREGA,
        CONSULTA_CEP,
        CONFIGURACAO_ENTREGA_LOJA,
      ],
      useFactory: (
        resolucao: ResolucaoTenant,
        repositorio: RepositorioZonasEntrega,
        ceps: ConsultaCep,
        configuracao: ConfiguracaoEntregaLoja,
      ) => new EntregaPublica(resolucao, repositorio, ceps, configuracao),
    },
    {
      provide: ConfigurarEntrega,
      inject: [CONFIGURACAO_ENTREGA_LOJA],
      useFactory: (lojas: ConfiguracaoEntregaLoja) =>
        new ConfigurarEntrega(lojas),
    },
  ],
  exports: [ZONAS_ENTREGA],
})
export class EntregasModule {}
