import { BullModule } from '@nestjs/bullmq';
import { Logger, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { FILA_VENCIMENTO_ASSINATURAS } from '../../compartilhado/filas/filas';
import {
  SITUACAO_LOJA,
  type ConsultaSituacaoLoja,
} from '../lojas/aplicacao/portas/situacao-loja.porta';
import { LojasModule } from '../lojas/lojas.module';
import { GerirPlanos } from './aplicacao/casos-de-uso/gerir-planos.caso-de-uso';
import { ListarPlanosDisponiveis } from './aplicacao/casos-de-uso/listar-planos-disponiveis.caso-de-uso';
import { ObterAssinatura } from './aplicacao/casos-de-uso/obter-assinatura.caso-de-uso';
import { VarrerAssinaturas } from './aplicacao/casos-de-uso/varrer-assinaturas.caso-de-uso';
import { ServicoAssinaturasParaAdministracao } from './aplicacao/assinaturas-para-administracao.servico';
import { ASSINATURAS_PARA_ADMINISTRACAO } from './aplicacao/portas/assinaturas-para-administracao.porta';
import {
  ASSINATURAS_PARA_CADASTRO,
  REPOSITORIO_ASSINATURAS,
  type RepositorioAssinaturas,
} from './aplicacao/portas/repositorio-assinaturas.porta';
import {
  REPOSITORIO_PLANOS,
  type RepositorioPlanos,
} from './aplicacao/portas/repositorio-planos.porta';
import { AssinaturaControlador } from './infraestrutura/entrada/assinatura.controlador';
import { ConsumidorVencimentoAssinaturas } from './infraestrutura/entrada/consumidor-vencimento-assinaturas';
import { PlanosControlador } from './infraestrutura/entrada/planos.controlador';
import {
  assinaturasEsquema,
  MODELO_ASSINATURAS,
} from './infraestrutura/saida/assinaturas.esquema';
import {
  MODELO_PLANOS,
  planosEsquema,
} from './infraestrutura/saida/planos.esquema';
import { RepositorioAssinaturasMongodb } from './infraestrutura/saida/repositorio-assinaturas.mongodb';
import { RepositorioPlanosMongodb } from './infraestrutura/saida/repositorio-planos.mongodb';

/**
 * Assinaturas do SaaS: os planos do Super Admin (B45, RF31), a assinatura em teste grátis de cada
 * loja e a situação dela no painel (B46, RF15, RF32). `autenticacao` grava a assinatura do
 * cadastro pela porta ASSINATURAS_PARA_CADASTRO.
 */
@Module({
  imports: [
    LojasModule,
    BullModule.registerQueue({ name: FILA_VENCIMENTO_ASSINATURAS }),
    MongooseModule.forFeature([
      { name: MODELO_PLANOS, schema: planosEsquema },
      { name: MODELO_ASSINATURAS, schema: assinaturasEsquema },
    ]),
  ],
  controllers: [PlanosControlador, AssinaturaControlador],
  providers: [
    provedorRepositorio(
      REPOSITORIO_PLANOS,
      MODELO_PLANOS,
      RepositorioPlanosMongodb,
    ),
    provedorRepositorio(
      REPOSITORIO_ASSINATURAS,
      MODELO_ASSINATURAS,
      RepositorioAssinaturasMongodb,
    ),
    {
      provide: ASSINATURAS_PARA_CADASTRO,
      useExisting: REPOSITORIO_ASSINATURAS,
    },
    {
      provide: ASSINATURAS_PARA_ADMINISTRACAO,
      inject: [REPOSITORIO_ASSINATURAS, REPOSITORIO_PLANOS],
      useFactory: (
        assinaturas: RepositorioAssinaturas,
        planos: RepositorioPlanos,
      ) => new ServicoAssinaturasParaAdministracao(assinaturas, planos),
    },
    {
      provide: GerirPlanos,
      inject: [REPOSITORIO_PLANOS],
      useFactory: (repositorio: RepositorioPlanos) =>
        new GerirPlanos(repositorio),
    },
    {
      provide: ListarPlanosDisponiveis,
      inject: [REPOSITORIO_PLANOS],
      useFactory: (repositorio: RepositorioPlanos) =>
        new ListarPlanosDisponiveis(repositorio),
    },
    {
      provide: ObterAssinatura,
      inject: [SITUACAO_LOJA, REPOSITORIO_ASSINATURAS, REPOSITORIO_PLANOS],
      useFactory: (
        lojas: ConsultaSituacaoLoja,
        assinaturas: RepositorioAssinaturas,
        planos: RepositorioPlanos,
      ) => new ObterAssinatura(lojas, assinaturas, planos),
    },
    {
      provide: VarrerAssinaturas,
      inject: [SITUACAO_LOJA, REPOSITORIO_ASSINATURAS],
      useFactory: (
        lojas: ConsultaSituacaoLoja,
        assinaturas: RepositorioAssinaturas,
      ) =>
        new VarrerAssinaturas(
          lojas,
          assinaturas,
          new Logger('VarrerAssinaturas'),
        ),
    },
    ConsumidorVencimentoAssinaturas,
  ],
  exports: [ASSINATURAS_PARA_CADASTRO, ASSINATURAS_PARA_ADMINISTRACAO],
})
export class AssinaturasModule {}
