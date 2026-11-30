import { BullModule } from '@nestjs/bullmq';
import { Logger, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import {
  FILA_ENVIO_EMAIL,
  OPCOES_JOB_ENVIO_EMAIL,
  FILA_VENCIMENTO_ASSINATURAS,
  FILA_WEBHOOKS_ASSINATURA,
} from '../../compartilhado/filas/filas';
import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import {
  SITUACAO_LOJA,
  type ConsultaSituacaoLoja,
} from '../lojas/aplicacao/portas/situacao-loja.porta';
import { LojasModule } from '../lojas/lojas.module';
import { GerirPlanos } from './aplicacao/casos-de-uso/gerir-planos.caso-de-uso';
import { ListarPlanosDisponiveis } from './aplicacao/casos-de-uso/listar-planos-disponiveis.caso-de-uso';
import { ObterAssinatura } from './aplicacao/casos-de-uso/obter-assinatura.caso-de-uso';
import { ProcessarNotificacaoAssinatura } from './aplicacao/casos-de-uso/processar-notificacao-assinatura.caso-de-uso';
import { ReavaliarSituacaoLoja } from './aplicacao/casos-de-uso/reavaliar-situacao-loja.caso-de-uso';
import { ReceberNotificacaoAssinatura } from './aplicacao/casos-de-uso/receber-notificacao-assinatura.caso-de-uso';
import { VarrerAssinaturas } from './aplicacao/casos-de-uso/varrer-assinaturas.caso-de-uso';
import { ServicoAssinaturasParaAdministracao } from './aplicacao/assinaturas-para-administracao.servico';
import { ASSINATURAS_PARA_ADMINISTRACAO } from './aplicacao/portas/assinaturas-para-administracao.porta';
import {
  COBRANCA_ASSINATURA,
  type CobrancaAssinatura,
} from './aplicacao/portas/cobranca-assinatura.porta';
import {
  FILA_AVISOS_ASSINATURA,
  type FilaAvisosAssinatura,
} from './aplicacao/portas/fila-avisos-assinatura.porta';
import {
  FILA_NOTIFICACOES_ASSINATURA,
  type FilaNotificacoesAssinatura,
} from './aplicacao/portas/fila-notificacoes-assinatura.porta';
import {
  REPOSITORIO_COBRANCAS_ASSINATURA,
  type RepositorioCobrancasAssinatura,
} from './aplicacao/portas/repositorio-cobrancas-assinatura.porta';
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
import { ConsumidorWebhooksAssinatura } from './infraestrutura/entrada/consumidor-webhooks-assinatura';
import { WebhookAssinaturaControlador } from './infraestrutura/entrada/webhook-assinatura.controlador';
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
import { CobrancaAssinaturaMercadoPago } from './infraestrutura/saida/cobranca-assinatura.mercado-pago';
import {
  cobrancasAssinaturaEsquema,
  MODELO_COBRANCAS_ASSINATURA,
} from './infraestrutura/saida/cobrancas-assinatura.esquema';
import { FilaAvisosAssinaturaBullmq } from './infraestrutura/saida/fila-avisos-assinatura.bullmq';
import { FilaNotificacoesAssinaturaBullmq } from './infraestrutura/saida/fila-notificacoes-assinatura.bullmq';
import { RepositorioCobrancasAssinaturaMongodb } from './infraestrutura/saida/repositorio-cobrancas-assinatura.mongodb';

/**
 * Assinaturas do SaaS: os planos do Super Admin (B45, RF31), a assinatura em teste grátis de cada
 * loja e a situação dela no painel (B46, RF15, RF32). `autenticacao` grava a assinatura do
 * cadastro pela porta ASSINATURAS_PARA_CADASTRO. B47: a cobrança recorrente no Mercado Pago, o
 * webhook e o consumidor `webhooks-assinatura`; a rota de assinar fica em AssinarPlanoModule, que
 * precisa do e-mail do lojista (módulo autenticacao) sem criar ciclo.
 */
@Module({
  imports: [
    LojasModule,
    BullModule.registerQueue(
      { name: FILA_VENCIMENTO_ASSINATURAS },
      { name: FILA_WEBHOOKS_ASSINATURA },
      { name: FILA_ENVIO_EMAIL, defaultJobOptions: OPCOES_JOB_ENVIO_EMAIL },
    ),
    MongooseModule.forFeature([
      { name: MODELO_PLANOS, schema: planosEsquema },
      { name: MODELO_ASSINATURAS, schema: assinaturasEsquema },
      { name: MODELO_COBRANCAS_ASSINATURA, schema: cobrancasAssinaturaEsquema },
    ]),
  ],
  controllers: [
    PlanosControlador,
    AssinaturaControlador,
    WebhookAssinaturaControlador,
  ],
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
      inject: [
        REPOSITORIO_ASSINATURAS,
        REPOSITORIO_PLANOS,
        ReavaliarSituacaoLoja,
      ],
      useFactory: (
        assinaturas: RepositorioAssinaturas,
        planos: RepositorioPlanos,
        reavaliar: ReavaliarSituacaoLoja,
      ) =>
        new ServicoAssinaturasParaAdministracao(assinaturas, planos, reavaliar),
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
    { provide: FILA_AVISOS_ASSINATURA, useClass: FilaAvisosAssinaturaBullmq },
    {
      provide: ReavaliarSituacaoLoja,
      inject: [
        SITUACAO_LOJA,
        REPOSITORIO_ASSINATURAS,
        FILA_AVISOS_ASSINATURA,
        RELOGIO,
      ],
      useFactory: (
        lojas: ConsultaSituacaoLoja,
        assinaturas: RepositorioAssinaturas,
        filaAvisos: FilaAvisosAssinatura,
        relogio: Relogio,
      ) =>
        new ReavaliarSituacaoLoja(
          lojas,
          assinaturas,
          filaAvisos,
          relogio,
          new Logger('ReavaliarSituacaoLoja'),
        ),
    },
    {
      provide: ObterAssinatura,
      inject: [
        SITUACAO_LOJA,
        REPOSITORIO_ASSINATURAS,
        REPOSITORIO_PLANOS,
        ReavaliarSituacaoLoja,
      ],
      useFactory: (
        lojas: ConsultaSituacaoLoja,
        assinaturas: RepositorioAssinaturas,
        planos: RepositorioPlanos,
        reavaliar: ReavaliarSituacaoLoja,
      ) => new ObterAssinatura(lojas, assinaturas, planos, reavaliar),
    },
    {
      provide: VarrerAssinaturas,
      inject: [
        SITUACAO_LOJA,
        REPOSITORIO_ASSINATURAS,
        ReavaliarSituacaoLoja,
        RELOGIO,
      ],
      useFactory: (
        lojas: ConsultaSituacaoLoja,
        assinaturas: RepositorioAssinaturas,
        reavaliar: ReavaliarSituacaoLoja,
        relogio: Relogio,
      ) =>
        new VarrerAssinaturas(
          lojas,
          assinaturas,
          reavaliar,
          relogio,
          new Logger('VarrerAssinaturas'),
        ),
    },
    ConsumidorVencimentoAssinaturas,
    provedorRepositorio(
      REPOSITORIO_COBRANCAS_ASSINATURA,
      MODELO_COBRANCAS_ASSINATURA,
      RepositorioCobrancasAssinaturaMongodb,
    ),
    {
      provide: COBRANCA_ASSINATURA,
      inject: [CONFIGURACAO],
      useFactory: ({ mercadoPago, mercadoPagoAssinatura }: Configuracao) =>
        new CobrancaAssinaturaMercadoPago({
          urlApi: mercadoPago.urlApi,
          ...mercadoPagoAssinatura,
        }),
    },
    {
      provide: FILA_NOTIFICACOES_ASSINATURA,
      useClass: FilaNotificacoesAssinaturaBullmq,
    },
    {
      provide: ReceberNotificacaoAssinatura,
      inject: [COBRANCA_ASSINATURA, FILA_NOTIFICACOES_ASSINATURA],
      useFactory: (
        cobranca: CobrancaAssinatura,
        fila: FilaNotificacoesAssinatura,
      ) => new ReceberNotificacaoAssinatura(cobranca, fila),
    },
    {
      provide: ProcessarNotificacaoAssinatura,
      inject: [
        COBRANCA_ASSINATURA,
        REPOSITORIO_ASSINATURAS,
        REPOSITORIO_COBRANCAS_ASSINATURA,
        ReavaliarSituacaoLoja,
      ],
      useFactory: (
        cobranca: CobrancaAssinatura,
        assinaturas: RepositorioAssinaturas,
        cobrancas: RepositorioCobrancasAssinatura,
        reavaliar: ReavaliarSituacaoLoja,
      ) =>
        new ProcessarNotificacaoAssinatura(
          cobranca,
          assinaturas,
          cobrancas,
          reavaliar,
          new Logger('ProcessarNotificacaoAssinatura'),
        ),
    },
    ConsumidorWebhooksAssinatura,
  ],
  exports: [
    ASSINATURAS_PARA_CADASTRO,
    ASSINATURAS_PARA_ADMINISTRACAO,
    REPOSITORIO_ASSINATURAS,
    REPOSITORIO_PLANOS,
    COBRANCA_ASSINATURA,
  ],
})
export class AssinaturasModule {}
