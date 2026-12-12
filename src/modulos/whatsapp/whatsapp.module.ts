import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import type { Redis } from 'ioredis';

import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import { CONEXAO_REDIS } from '../../compartilhado/filas/conexao-redis';
import { FILA_CONEXOES_WHATSAPP } from '../../compartilhado/filas/filas';
import {
  EMISSOR_TEMPO_REAL,
  type EmissorTempoReal,
} from '../../compartilhado/tempo-real/emissor-tempo-real.porta';
import { TempoRealModule } from '../../compartilhado/tempo-real/tempo-real.module';
import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import {
  TOKENS_ALEATORIOS,
  type TokensAleatorios,
} from '../../compartilhado/tokens/tokens-aleatorios.porta';
import {
  CONEXAO_WHATSAPP_LOJA,
  type ConexaoWhatsappLoja,
} from '../lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
import { LojasModule } from '../lojas/lojas.module';
import { AtualizarConexaoWhatsapp } from './aplicacao/casos-de-uso/atualizar-conexao-whatsapp.caso-de-uso';
import { IniciarConexaoWhatsapp } from './aplicacao/casos-de-uso/iniciar-conexao-whatsapp.caso-de-uso';
import { NotificarQrCodeWhatsapp } from './aplicacao/casos-de-uso/notificar-qr-code-whatsapp.caso-de-uso';
import { ObterWhatsapp } from './aplicacao/casos-de-uso/obter-whatsapp.caso-de-uso';
import { ReceberWebhookWhatsapp } from './aplicacao/casos-de-uso/receber-webhook-whatsapp.caso-de-uso';
import { VarrerConexoesWhatsapp } from './aplicacao/casos-de-uso/varrer-conexoes-whatsapp.caso-de-uso';
import { CADENCIA_ENVIO } from './aplicacao/portas/cadencia-envio.porta';
import {
  FILA_CONEXOES_WHATSAPP_PORTA,
  type FilaConexoesWhatsapp,
} from './aplicacao/portas/fila-conexoes-whatsapp.porta';
import { ServicoEnvioWhatsapp } from './aplicacao/servico-envio-whatsapp';
import { ENVIO_WHATSAPP } from './aplicacao/portas/envio-whatsapp.porta';
import {
  NOTIFICADOR_WHATSAPP,
  type NotificadorWhatsapp,
} from './aplicacao/portas/notificador-whatsapp.porta';
import {
  NUMEROS_SEM_WHATSAPP,
  type NumerosSemWhatsapp,
} from './aplicacao/portas/numeros-sem-whatsapp.porta';
import {
  PROVEDOR_WHATSAPP,
  type ProvedorWhatsapp,
} from './aplicacao/portas/provedor-whatsapp.porta';
import { sortear } from './dominio/ritmo-envio';
import { ConsumidorConexoesWhatsapp } from './infraestrutura/entrada/consumidor-conexoes-whatsapp';
import { WebhookWhatsappControlador } from './infraestrutura/entrada/webhook-whatsapp.controlador';
import { WhatsappControlador } from './infraestrutura/entrada/whatsapp.controlador';
import { CadenciaEnvioRedis } from './infraestrutura/saida/cadencia-envio.redis';
import { FilaConexoesWhatsappBullmq } from './infraestrutura/saida/fila-conexoes-whatsapp.bullmq';
import { NotificadorWhatsappSocketio } from './infraestrutura/saida/notificador-whatsapp.socketio';
import { NumerosSemWhatsappRedis } from './infraestrutura/saida/numeros-sem-whatsapp.redis';
import { ProvedorWhatsappEvolution } from './infraestrutura/saida/provedor-whatsapp.evolution';

/**
 * WhatsApp da loja (RF30, RNF04): adaptador da Evolution API (B30), rotas de situação e QR Code
 * no painel (B31) e webhook, fila `conexoes-whatsapp`, tempo real e varredura (B32). O envio de
 * texto (`EnvioWhatsapp`) chega em B33.
 */
@Module({
  imports: [
    LojasModule,
    TempoRealModule,
    BullModule.registerQueue({ name: FILA_CONEXOES_WHATSAPP }),
  ],
  controllers: [WhatsappControlador, WebhookWhatsappControlador],
  providers: [
    {
      provide: PROVEDOR_WHATSAPP,
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) =>
        new ProvedorWhatsappEvolution(configuracao.evolution),
    },
    {
      provide: FILA_CONEXOES_WHATSAPP_PORTA,
      useClass: FilaConexoesWhatsappBullmq,
    },
    {
      provide: NOTIFICADOR_WHATSAPP,
      inject: [EMISSOR_TEMPO_REAL],
      useFactory: (emissor: EmissorTempoReal) =>
        new NotificadorWhatsappSocketio(emissor),
    },
    {
      provide: ObterWhatsapp,
      inject: [CONEXAO_WHATSAPP_LOJA],
      useFactory: (conexaoLoja: ConexaoWhatsappLoja) =>
        new ObterWhatsapp(conexaoLoja),
    },
    {
      provide: IniciarConexaoWhatsapp,
      inject: [
        CONEXAO_WHATSAPP_LOJA,
        PROVEDOR_WHATSAPP,
        TOKENS_ALEATORIOS,
        RELOGIO,
        CONFIGURACAO,
      ],
      useFactory: (
        conexaoLoja: ConexaoWhatsappLoja,
        provedor: ProvedorWhatsapp,
        tokens: TokensAleatorios,
        relogio: Relogio,
        configuracao: Configuracao,
      ) =>
        new IniciarConexaoWhatsapp(
          conexaoLoja,
          provedor,
          tokens,
          relogio,
          configuracao.evolution.urlRetorno,
        ),
    },
    {
      provide: ReceberWebhookWhatsapp,
      inject: [
        CONEXAO_WHATSAPP_LOJA,
        PROVEDOR_WHATSAPP,
        FILA_CONEXOES_WHATSAPP_PORTA,
      ],
      useFactory: (
        conexaoLoja: ConexaoWhatsappLoja,
        provedor: ProvedorWhatsapp,
        fila: FilaConexoesWhatsapp,
      ) => new ReceberWebhookWhatsapp(conexaoLoja, provedor, fila),
    },
    {
      provide: AtualizarConexaoWhatsapp,
      inject: [
        CONEXAO_WHATSAPP_LOJA,
        PROVEDOR_WHATSAPP,
        NOTIFICADOR_WHATSAPP,
        RELOGIO,
      ],
      useFactory: (
        conexaoLoja: ConexaoWhatsappLoja,
        provedor: ProvedorWhatsapp,
        notificador: NotificadorWhatsapp,
        relogio: Relogio,
      ) =>
        new AtualizarConexaoWhatsapp(
          conexaoLoja,
          provedor,
          notificador,
          relogio,
        ),
    },
    {
      provide: NotificarQrCodeWhatsapp,
      inject: [CONEXAO_WHATSAPP_LOJA, NOTIFICADOR_WHATSAPP],
      useFactory: (
        conexaoLoja: ConexaoWhatsappLoja,
        notificador: NotificadorWhatsapp,
      ) => new NotificarQrCodeWhatsapp(conexaoLoja, notificador),
    },
    {
      provide: VarrerConexoesWhatsapp,
      inject: [CONEXAO_WHATSAPP_LOJA, FILA_CONEXOES_WHATSAPP_PORTA],
      useFactory: (
        conexaoLoja: ConexaoWhatsappLoja,
        fila: FilaConexoesWhatsapp,
      ) => new VarrerConexoesWhatsapp(conexaoLoja, fila),
    },
    {
      provide: ENVIO_WHATSAPP,
      inject: [CONEXAO_WHATSAPP_LOJA, PROVEDOR_WHATSAPP, NUMEROS_SEM_WHATSAPP],
      useFactory: (
        conexaoLoja: ConexaoWhatsappLoja,
        provedor: ProvedorWhatsapp,
        semWhatsapp: NumerosSemWhatsapp,
      ) =>
        new ServicoEnvioWhatsapp(conexaoLoja, provedor, semWhatsapp, sortear),
    },
    {
      provide: NUMEROS_SEM_WHATSAPP,
      inject: [CONEXAO_REDIS],
      useFactory: (redis: Redis) => new NumerosSemWhatsappRedis(redis),
    },
    {
      provide: CADENCIA_ENVIO,
      inject: [CONEXAO_REDIS, RELOGIO],
      useFactory: (redis: Redis, relogio: Relogio) =>
        new CadenciaEnvioRedis(redis, relogio, sortear),
    },
    ConsumidorConexoesWhatsapp,
  ],
  exports: [PROVEDOR_WHATSAPP, ENVIO_WHATSAPP, CADENCIA_ENVIO],
})
export class WhatsappModule {}
