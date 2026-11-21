import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import type { Redis } from 'ioredis';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import { CONEXAO_REDIS } from '../../compartilhado/filas/conexao-redis';
import {
  RESOLUCAO_TENANT,
  type ResolucaoTenant,
} from '../../compartilhado/tenant/resolucao-tenant.porta';
import { LojasModule } from '../lojas/lojas.module';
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
import { EntregaPublicaControlador } from './infraestrutura/entrada/entrega-publica.controlador';
import { ZonasEntregaControlador } from './infraestrutura/entrada/zonas-entrega.controlador';
import { CacheTextoRedis } from './infraestrutura/saida/cache-texto.redis';
import { ConsultaCepViaCep } from './infraestrutura/saida/consulta-cep.viacep';
import { FonteViaCepFetch } from './infraestrutura/saida/fonte-viacep.fetch';
import { RepositorioZonasEntregaMongodb } from './infraestrutura/saida/repositorio-zonas-entrega.mongodb';
import {
  MODELO_ZONAS_ENTREGA,
  zonasEntregaEsquema,
} from './infraestrutura/saida/zonas-entrega.esquema';

/**
 * Entregas: zonas de entrega do painel (fatia B14, RF11), bairros atendidos e consulta de CEP do
 * cliente (fatia B15, RF16, RNF16) e a porta ZONAS_ENTREGA, que acha a zona do endereço de um
 * pedido (ARQUITETURA-BACKEND.md, seção 2.6).
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MODELO_ZONAS_ENTREGA, schema: zonasEntregaEsquema },
    ]),
    LojasModule,
  ],
  controllers: [ZonasEntregaControlador, EntregaPublicaControlador],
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
      provide: CONSULTA_CEP,
      inject: [CONFIGURACAO, CONEXAO_REDIS],
      useFactory: (configuracao: Configuracao, redis: Redis) =>
        new ConsultaCepViaCep(
          new FonteViaCepFetch(configuracao.viacepUrl),
          new CacheTextoRedis(redis),
        ),
    },
    {
      provide: EntregaPublica,
      inject: [RESOLUCAO_TENANT, REPOSITORIO_ZONAS_ENTREGA, CONSULTA_CEP],
      useFactory: (
        resolucao: ResolucaoTenant,
        repositorio: RepositorioZonasEntrega,
        ceps: ConsultaCep,
      ) => new EntregaPublica(resolucao, repositorio, ceps),
    },
  ],
  exports: [ZONAS_ENTREGA],
})
export class EntregasModule {}
