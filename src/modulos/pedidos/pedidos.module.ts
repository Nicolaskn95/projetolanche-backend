import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import {
  UNIDADE_TRABALHO,
  type UnidadeTrabalho,
} from '../../compartilhado/banco/unidade-trabalho.porta';
import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import {
  FILA_CANCELAMENTO_AUTOMATICO,
  FILA_ENVIO_WHATSAPP,
  FILA_ESTORNOS_PIX,
  FILA_EXPIRACAO_PIX,
  FILA_WEBHOOKS_PIX,
} from '../../compartilhado/filas/filas';
import {
  EMISSOR_TEMPO_REAL,
  type EmissorTempoReal,
} from '../../compartilhado/tempo-real/emissor-tempo-real.porta';
import { TempoRealModule } from '../../compartilhado/tempo-real/tempo-real.module';
import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import {
  RESOLUCAO_TENANT,
  type ResolucaoTenant,
} from '../../compartilhado/tenant/resolucao-tenant.porta';
import {
  TOKENS_ALEATORIOS,
  type TokensAleatorios,
} from '../../compartilhado/tokens/tokens-aleatorios.porta';
import { CardapioModule } from '../cardapio/cardapio.module';
import {
  CARDAPIO_PARA_PEDIDO,
  type CardapioParaPedido,
} from '../cardapio/aplicacao/portas/cardapio-para-pedido.porta';
import { ClientesModule } from '../clientes/clientes.module';
import {
  CLIENTES,
  type Clientes,
} from '../clientes/aplicacao/portas/clientes.porta';
import {
  ENTREGADORES_PARA_PEDIDO,
  type EntregadoresParaPedido,
} from '../entregadores/aplicacao/portas/entregadores-para-pedido.porta';
import { EntregadoresModule } from '../entregadores/entregadores.module';
import { CalcularEntregaRaio } from '../entregas/aplicacao/casos-de-uso/calcular-entrega-raio.caso-de-uso';
import { EntregasModule } from '../entregas/entregas.module';
import {
  ZONAS_ENTREGA,
  type ZonasEntrega,
} from '../entregas/aplicacao/portas/zonas-entrega.porta';
import { LojasModule } from '../lojas/lojas.module';
import {
  CONFIGURACAO_ENTREGA_LOJA,
  type ConfiguracaoEntregaLoja,
} from '../lojas/aplicacao/portas/configuracao-entrega-loja.porta';
import {
  LOJAS_PARA_PEDIDO,
  type LojasParaPedido,
} from '../lojas/aplicacao/portas/lojas-para-pedido.porta';
import {
  PAGAMENTOS_PIX,
  type PagamentosPix,
} from '../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import {
  CONFIGURACAO_PIX_PARA_CHECKOUT,
  type ConfiguracaoPixParaCheckout,
} from '../pagamentos/aplicacao/portas/configuracao-pix-para-checkout.porta';
import { PagamentosModule } from '../pagamentos/pagamentos.module';
import {
  ENVIO_WHATSAPP,
  type EnvioWhatsapp,
} from '../whatsapp/aplicacao/portas/envio-whatsapp.porta';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { AvancarStatusPedido } from './aplicacao/casos-de-uso/avancar-status-pedido.caso-de-uso';
import {
  CUPONS_PARA_PEDIDO,
  type CuponsParaPedido,
} from '../cupons/aplicacao/portas/cupons-para-pedido.porta';
import { CuponsModule } from '../cupons/cupons.module';
import { CancelarPedidoCliente } from './aplicacao/casos-de-uso/cancelar-pedido-cliente.caso-de-uso';
import { ConfirmarPagamentoPix } from './aplicacao/casos-de-uso/confirmar-pagamento-pix.caso-de-uso';
import { ProcessarNotificacaoPagamentoPix } from './aplicacao/casos-de-uso/processar-notificacao-pagamento-pix.caso-de-uso';
import { CancelarPedidoLoja } from './aplicacao/casos-de-uso/cancelar-pedido-loja.caso-de-uso';
import { EstornarPagamentoPix } from './aplicacao/casos-de-uso/estornar-pagamento-pix.caso-de-uso';
import { ExpirarPagamentoPix } from './aplicacao/casos-de-uso/expirar-pagamento-pix.caso-de-uso';
import { VarrerPagamentosPix } from './aplicacao/casos-de-uso/varrer-pagamentos-pix.caso-de-uso';
import { EnviarMensagemEntregadorCancelamento } from './aplicacao/casos-de-uso/enviar-mensagem-entregador-cancelamento.caso-de-uso';
import { EnviarMensagemEntregador } from './aplicacao/casos-de-uso/enviar-mensagem-entregador.caso-de-uso';
import { EnviarMensagemStatus } from './aplicacao/casos-de-uso/enviar-mensagem-status.caso-de-uso';
import { CriarPedido } from './aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { ObterFaturamentoMes } from './aplicacao/casos-de-uso/obter-faturamento-mes.caso-de-uso';
import { ContarEntregasPorEntregador } from './aplicacao/casos-de-uso/contar-entregas-por-entregador.caso-de-uso';
import { ExcluirDadosCliente } from './aplicacao/casos-de-uso/excluir-dados-cliente.caso-de-uso';
import { ReaplicarExclusoes } from './aplicacao/casos-de-uso/reaplicar-exclusoes.caso-de-uso';
import { ListarPedidosCliente } from './aplicacao/casos-de-uso/listar-pedidos-cliente.caso-de-uso';
import { ListarCanceladosAutomaticamente } from './aplicacao/casos-de-uso/listar-cancelados-automaticamente.caso-de-uso';
import { ListarEstornosPix } from './aplicacao/casos-de-uso/listar-estornos-pix.caso-de-uso';
import { ListarPedidosPainel } from './aplicacao/casos-de-uso/listar-pedidos-painel.caso-de-uso';
import { ObterPedidoAcompanhamento } from './aplicacao/casos-de-uso/obter-pedido-acompanhamento.caso-de-uso';
import { RecusarPedido } from './aplicacao/casos-de-uso/recusar-pedido.caso-de-uso';
import { CancelarPorFaltaDeResposta } from './aplicacao/casos-de-uso/cancelar-por-falta-de-resposta.caso-de-uso';
import { VarrerPedidosNovos } from './aplicacao/casos-de-uso/varrer-pedidos-novos.caso-de-uso';
import {
  AGENDADOR_CANCELAMENTO,
  type AgendadorCancelamento,
} from './aplicacao/portas/agendador-cancelamento.porta';
import { ConsumidorCancelamentoAutomatico } from './infraestrutura/entrada/consumidor-cancelamento-automatico';
import { AgendadorCancelamentoBullmq } from './infraestrutura/saida/agendador-cancelamento.bullmq';
import { GravacaoPedido } from './aplicacao/gravacao-pedido';
import { MudancaNoPainel } from './aplicacao/mudanca-no-painel';
import {
  AGENDADOR_MENSAGENS,
  type AgendadorMensagens,
} from './aplicacao/portas/agendador-mensagens.porta';
import {
  AGENDADOR_PIX,
  type AgendadorPix,
} from './aplicacao/portas/agendador-pix.porta';
import {
  NOTIFICADOR_PEDIDOS,
  type NotificadorPedidos,
} from './aplicacao/portas/notificador-pedidos.porta';
import {
  REPOSITORIO_CONTADORES,
  type RepositorioContadores,
} from './aplicacao/portas/repositorio-contadores.porta';
import {
  REPOSITORIO_PEDIDOS,
  type RepositorioPedidos,
} from './aplicacao/portas/repositorio-pedidos.porta';
import { PEDIDOS_PARA_ADMINISTRACAO } from './aplicacao/portas/pedidos-para-administracao.porta';
import { CanalAcompanhamentoSocketio } from './infraestrutura/entrada/canal-acompanhamento.socketio';
import { ConsumidorEnvioWhatsapp } from './infraestrutura/entrada/consumidor-envio-whatsapp';
import { ConsumidorEstornosPix } from './infraestrutura/entrada/consumidor-estornos-pix';
import { ConsumidorExpiracaoPix } from './infraestrutura/entrada/consumidor-expiracao-pix';
import { ConsumidorWebhooksPix } from './infraestrutura/entrada/consumidor-webhooks-pix';
import { PedidosClienteControlador } from './infraestrutura/entrada/pedidos-cliente.controlador';
import { PedidosPainelControlador } from './infraestrutura/entrada/pedidos-painel.controlador';
import { PedidosPublicoControlador } from './infraestrutura/entrada/pedidos-publico.controlador';
import { AgendadorMensagensBullmq } from './infraestrutura/saida/agendador-mensagens.bullmq';
import { AgendadorPixBullmq } from './infraestrutura/saida/agendador-pix.bullmq';
import {
  contadoresEsquema,
  MODELO_CONTADORES,
} from './infraestrutura/saida/contadores.esquema';
import { NotificadorPedidosSocketio } from './infraestrutura/saida/notificador-pedidos.socketio';
import {
  MODELO_PEDIDOS,
  pedidosEsquema,
} from './infraestrutura/saida/pedidos.esquema';
import { PedidosParaAdministracaoMongodb } from './infraestrutura/saida/pedidos-para-administracao.mongodb';
import { RepositorioContadoresMongodb } from './infraestrutura/saida/repositorio-contadores.mongodb';
import { RepositorioPedidosMongodb } from './infraestrutura/saida/repositorio-pedidos.mongodb';

/**
 * Pedidos: criação pelo cliente final (fatia B17, RF03 a RF06, RNF10), acompanhamento e
 * cancelamento pelo cliente (fatia B18, RF17, RF19), Kanban, recusa e cancelamento pelo lojista
 * (fatia B19, RF09, RF26) e o tempo real: canal `/acompanhamento` e avisos pelo Socket.io
 * (fatia B20, RF09, RF17); o pedido com PIX e o agendamento da expiração (fatia B23, RF06, RNF02), a confirmação do pagamento pela fila `webhooks-pix` e o agendamento do
 * estorno (fatia B24, RF10, seção 5.4), a expiração do PIX, a varredura e o cancelamento antes do
 * pagamento (fatia B25, RF19, seção 5.4) e o estorno do PIX pago, pela fila `estornos-pix` (fatia B26,
 * RF26, seção 5.4) as mensagens de status ao cliente pela fila `envio-whatsapp` (fatia B33, RF07) e o despacho
 * com entregador e a mensagem ao motoboy (fatia B35, RF28); o cupom no pedido, com a reserva e a
 * devolução do uso (fatia B40, seção 11.29); o histórico de pedidos do cliente (fatia B41, RF13); o
 * cancelamento automático por falta de resposta, pela fila `cancelamento-automatico` (fatia B70, RF37).
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MODELO_PEDIDOS, schema: pedidosEsquema },
      { name: MODELO_CONTADORES, schema: contadoresEsquema },
    ]),
    LojasModule,
    CardapioModule,
    EntregasModule,
    EntregadoresModule,
    ClientesModule,
    CuponsModule,
    TempoRealModule,
    PagamentosModule,
    WhatsappModule,
    BullModule.registerQueue(
      { name: FILA_ENVIO_WHATSAPP },
      { name: FILA_EXPIRACAO_PIX },
      { name: FILA_ESTORNOS_PIX },
      { name: FILA_WEBHOOKS_PIX },
      { name: FILA_CANCELAMENTO_AUTOMATICO },
    ),
  ],
  controllers: [
    PedidosPublicoControlador,
    PedidosPainelControlador,
    PedidosClienteControlador,
  ],
  providers: [
    provedorRepositorio(
      PEDIDOS_PARA_ADMINISTRACAO,
      MODELO_PEDIDOS,
      PedidosParaAdministracaoMongodb,
    ),
    provedorRepositorio(
      REPOSITORIO_PEDIDOS,
      MODELO_PEDIDOS,
      RepositorioPedidosMongodb,
    ),
    provedorRepositorio(
      REPOSITORIO_CONTADORES,
      MODELO_CONTADORES,
      RepositorioContadoresMongodb,
    ),
    CanalAcompanhamentoSocketio,
    { provide: AGENDADOR_PIX, useClass: AgendadorPixBullmq },
    { provide: AGENDADOR_MENSAGENS, useClass: AgendadorMensagensBullmq },
    { provide: AGENDADOR_CANCELAMENTO, useClass: AgendadorCancelamentoBullmq },
    {
      provide: NOTIFICADOR_PEDIDOS,
      inject: [EMISSOR_TEMPO_REAL],
      useFactory: (emissor: EmissorTempoReal) =>
        new NotificadorPedidosSocketio(emissor),
    },
    {
      provide: GravacaoPedido,
      inject: [
        UNIDADE_TRABALHO,
        REPOSITORIO_CONTADORES,
        CLIENTES,
        REPOSITORIO_PEDIDOS,
        PAGAMENTOS_PIX,
        CUPONS_PARA_PEDIDO,
        TOKENS_ALEATORIOS,
        RELOGIO,
      ],
      useFactory: (
        unidade: UnidadeTrabalho,
        contadores: RepositorioContadores,
        clientes: Clientes,
        pedidos: RepositorioPedidos,
        pagamentos: PagamentosPix,
        cupons: CuponsParaPedido,
        tokens: TokensAleatorios,
        relogio: Relogio,
      ) =>
        new GravacaoPedido(
          unidade,
          contadores,
          clientes,
          pedidos,
          pagamentos,
          cupons,
          tokens,
          relogio,
        ),
    },
    {
      provide: CriarPedido,
      inject: [
        RESOLUCAO_TENANT,
        REPOSITORIO_PEDIDOS,
        LOJAS_PARA_PEDIDO,
        ZONAS_ENTREGA,
        CARDAPIO_PARA_PEDIDO,
        GravacaoPedido,
        NOTIFICADOR_PEDIDOS,
        PAGAMENTOS_PIX,
        AGENDADOR_PIX,
        AGENDADOR_MENSAGENS,
        CUPONS_PARA_PEDIDO,
        RELOGIO,
        CONFIGURACAO_PIX_PARA_CHECKOUT,
        AGENDADOR_CANCELAMENTO,
        CONFIGURACAO_ENTREGA_LOJA,
        CalcularEntregaRaio,
      ],
      useFactory: (
        resolucao: ResolucaoTenant,
        pedidos: RepositorioPedidos,
        lojas: LojasParaPedido,
        zonas: ZonasEntrega,
        cardapio: CardapioParaPedido,
        gravacao: GravacaoPedido,
        notificador: NotificadorPedidos,
        pagamentos: PagamentosPix,
        agendador: AgendadorPix,
        mensagens: AgendadorMensagens,
        cupons: CuponsParaPedido,
        relogio: Relogio,
        configuracaoPix: ConfiguracaoPixParaCheckout,
        cancelamentos: AgendadorCancelamento,
        configuracaoEntrega: ConfiguracaoEntregaLoja,
        entregaRaio: CalcularEntregaRaio,
      ) =>
        new CriarPedido(
          resolucao,
          pedidos,
          lojas,
          zonas,
          cardapio,
          gravacao,
          notificador,
          pagamentos,
          agendador,
          mensagens,
          cupons,
          relogio,
          configuracaoPix,
          cancelamentos,
          configuracaoEntrega,
          entregaRaio,
        ),
    },
    {
      provide: ConfirmarPagamentoPix,
      inject: [
        UNIDADE_TRABALHO,
        REPOSITORIO_PEDIDOS,
        PAGAMENTOS_PIX,
        NOTIFICADOR_PEDIDOS,
        RELOGIO,
        AGENDADOR_MENSAGENS,
        LOJAS_PARA_PEDIDO,
        AGENDADOR_CANCELAMENTO,
      ],
      useFactory: (
        unidade: UnidadeTrabalho,
        pedidos: RepositorioPedidos,
        pagamentos: PagamentosPix,
        notificador: NotificadorPedidos,
        relogio: Relogio,
        mensagens: AgendadorMensagens,
        lojas: LojasParaPedido,
        cancelamentos: AgendadorCancelamento,
      ) =>
        new ConfirmarPagamentoPix(
          unidade,
          pedidos,
          pagamentos,
          notificador,
          relogio,
          mensagens,
          lojas,
          cancelamentos,
        ),
    },
    {
      provide: ProcessarNotificacaoPagamentoPix,
      inject: [
        PAGAMENTOS_PIX,
        REPOSITORIO_PEDIDOS,
        ConfirmarPagamentoPix,
        AGENDADOR_PIX,
        RELOGIO,
      ],
      useFactory: (
        pagamentos: PagamentosPix,
        pedidos: RepositorioPedidos,
        confirmar: ConfirmarPagamentoPix,
        agendador: AgendadorPix,
        relogio: Relogio,
      ) =>
        new ProcessarNotificacaoPagamentoPix(
          pagamentos,
          pedidos,
          confirmar,
          agendador,
          relogio,
        ),
    },
    {
      provide: ExpirarPagamentoPix,
      inject: [
        UNIDADE_TRABALHO,
        PAGAMENTOS_PIX,
        REPOSITORIO_PEDIDOS,
        ConfirmarPagamentoPix,
        NOTIFICADOR_PEDIDOS,
        AGENDADOR_PIX,
        RELOGIO,
        AGENDADOR_MENSAGENS,
        CUPONS_PARA_PEDIDO,
      ],
      useFactory: (
        unidade: UnidadeTrabalho,
        pagamentos: PagamentosPix,
        pedidos: RepositorioPedidos,
        confirmar: ConfirmarPagamentoPix,
        notificador: NotificadorPedidos,
        agendador: AgendadorPix,
        relogio: Relogio,
        mensagens: AgendadorMensagens,
        cupons: CuponsParaPedido,
      ) =>
        new ExpirarPagamentoPix(
          unidade,
          pagamentos,
          pedidos,
          confirmar,
          notificador,
          agendador,
          relogio,
          mensagens,
          cupons,
        ),
    },
    {
      provide: VarrerPagamentosPix,
      inject: [PAGAMENTOS_PIX, REPOSITORIO_PEDIDOS, AGENDADOR_PIX, RELOGIO],
      useFactory: (
        pagamentos: PagamentosPix,
        pedidos: RepositorioPedidos,
        agendador: AgendadorPix,
        relogio: Relogio,
      ) => new VarrerPagamentosPix(pagamentos, pedidos, agendador, relogio),
    },
    {
      provide: EstornarPagamentoPix,
      inject: [
        PAGAMENTOS_PIX,
        REPOSITORIO_PEDIDOS,
        NOTIFICADOR_PEDIDOS,
        RELOGIO,
      ],
      useFactory: (
        pagamentos: PagamentosPix,
        pedidos: RepositorioPedidos,
        notificador: NotificadorPedidos,
        relogio: Relogio,
      ) => new EstornarPagamentoPix(pagamentos, pedidos, notificador, relogio),
    },
    {
      provide: EnviarMensagemStatus,
      inject: [
        REPOSITORIO_PEDIDOS,
        LOJAS_PARA_PEDIDO,
        ENVIO_WHATSAPP,
        CONFIGURACAO,
      ],
      useFactory: (
        pedidos: RepositorioPedidos,
        lojas: LojasParaPedido,
        envio: EnvioWhatsapp,
        configuracao: Configuracao,
      ) =>
        new EnviarMensagemStatus(
          pedidos,
          lojas,
          envio,
          configuracao.urlFrontend,
        ),
    },
    {
      provide: EnviarMensagemEntregador,
      inject: [REPOSITORIO_PEDIDOS, LOJAS_PARA_PEDIDO, ENVIO_WHATSAPP],
      useFactory: (
        pedidos: RepositorioPedidos,
        lojas: LojasParaPedido,
        envio: EnvioWhatsapp,
      ) => new EnviarMensagemEntregador(pedidos, lojas, envio),
    },
    {
      provide: EnviarMensagemEntregadorCancelamento,
      inject: [REPOSITORIO_PEDIDOS, LOJAS_PARA_PEDIDO, ENVIO_WHATSAPP],
      useFactory: (
        pedidos: RepositorioPedidos,
        lojas: LojasParaPedido,
        envio: EnvioWhatsapp,
      ) => new EnviarMensagemEntregadorCancelamento(pedidos, lojas, envio),
    },
    {
      provide: CancelarPorFaltaDeResposta,
      inject: [MudancaNoPainel, NOTIFICADOR_PEDIDOS],
      useFactory: (mudanca: MudancaNoPainel, notificador: NotificadorPedidos) =>
        new CancelarPorFaltaDeResposta(mudanca, notificador),
    },
    {
      provide: VarrerPedidosNovos,
      inject: [REPOSITORIO_PEDIDOS, AGENDADOR_CANCELAMENTO, RELOGIO],
      useFactory: (
        pedidos: RepositorioPedidos,
        agendador: AgendadorCancelamento,
        relogio: Relogio,
      ) => new VarrerPedidosNovos({ pedidos, agendador, relogio }),
    },
    ConsumidorCancelamentoAutomatico,
    ConsumidorEnvioWhatsapp,
    ConsumidorWebhooksPix,
    ConsumidorExpiracaoPix,
    ConsumidorEstornosPix,
    {
      provide: ObterPedidoAcompanhamento,
      inject: [RESOLUCAO_TENANT, REPOSITORIO_PEDIDOS, PAGAMENTOS_PIX],
      useFactory: (
        resolucao: ResolucaoTenant,
        pedidos: RepositorioPedidos,
        pagamentos: PagamentosPix,
      ) => new ObterPedidoAcompanhamento(resolucao, pedidos, pagamentos),
    },
    {
      provide: CancelarPedidoCliente,
      inject: [
        RESOLUCAO_TENANT,
        REPOSITORIO_PEDIDOS,
        RELOGIO,
        NOTIFICADOR_PEDIDOS,
        PAGAMENTOS_PIX,
        UNIDADE_TRABALHO,
        AGENDADOR_PIX,
        AGENDADOR_MENSAGENS,
        CUPONS_PARA_PEDIDO,
      ],
      useFactory: (
        resolucao: ResolucaoTenant,
        pedidos: RepositorioPedidos,
        relogio: Relogio,
        notificador: NotificadorPedidos,
        pagamentos: PagamentosPix,
        unidade: UnidadeTrabalho,
        agendador: AgendadorPix,
        mensagens: AgendadorMensagens,
        cupons: CuponsParaPedido,
      ) =>
        new CancelarPedidoCliente(
          resolucao,
          pedidos,
          relogio,
          notificador,
          pagamentos,
          unidade,
          agendador,
          mensagens,
          cupons,
        ),
    },
    {
      provide: ListarPedidosPainel,
      inject: [REPOSITORIO_PEDIDOS, RELOGIO, PAGAMENTOS_PIX],
      useFactory: (
        pedidos: RepositorioPedidos,
        relogio: Relogio,
        pagamentos: PagamentosPix,
      ) => new ListarPedidosPainel(pedidos, relogio, pagamentos),
    },
    {
      provide: ListarCanceladosAutomaticamente,
      inject: [REPOSITORIO_PEDIDOS, RELOGIO, PAGAMENTOS_PIX],
      useFactory: (
        pedidos: RepositorioPedidos,
        relogio: Relogio,
        pagamentos: PagamentosPix,
      ) => new ListarCanceladosAutomaticamente(pedidos, relogio, pagamentos),
    },
    {
      provide: ListarEstornosPix,
      inject: [REPOSITORIO_PEDIDOS, RELOGIO, PAGAMENTOS_PIX],
      useFactory: (
        pedidos: RepositorioPedidos,
        relogio: Relogio,
        pagamentos: PagamentosPix,
      ) => new ListarEstornosPix(pedidos, relogio, pagamentos),
    },
    {
      provide: MudancaNoPainel,
      inject: [
        REPOSITORIO_PEDIDOS,
        RELOGIO,
        NOTIFICADOR_PEDIDOS,
        PAGAMENTOS_PIX,
        UNIDADE_TRABALHO,
        AGENDADOR_PIX,
        AGENDADOR_MENSAGENS,
        CUPONS_PARA_PEDIDO,
      ],
      useFactory: (
        pedidos: RepositorioPedidos,
        relogio: Relogio,
        notificador: NotificadorPedidos,
        pagamentos: PagamentosPix,
        unidade: UnidadeTrabalho,
        agendador: AgendadorPix,
        mensagens: AgendadorMensagens,
        cupons: CuponsParaPedido,
      ) =>
        new MudancaNoPainel(
          pedidos,
          relogio,
          notificador,
          pagamentos,
          unidade,
          agendador,
          mensagens,
          cupons,
        ),
    },
    {
      provide: AvancarStatusPedido,
      inject: [LOJAS_PARA_PEDIDO, MudancaNoPainel, ENTREGADORES_PARA_PEDIDO],
      useFactory: (
        lojas: LojasParaPedido,
        mudanca: MudancaNoPainel,
        entregadores: EntregadoresParaPedido,
      ) => new AvancarStatusPedido(lojas, mudanca, entregadores),
    },
    {
      provide: ContarEntregasPorEntregador,
      inject: [REPOSITORIO_PEDIDOS, ENTREGADORES_PARA_PEDIDO],
      useFactory: (
        pedidos: RepositorioPedidos,
        entregadores: EntregadoresParaPedido,
      ) => new ContarEntregasPorEntregador(pedidos, entregadores),
    },
    {
      provide: ObterFaturamentoMes,
      inject: [REPOSITORIO_PEDIDOS, RELOGIO],
      useFactory: (pedidos: RepositorioPedidos, relogio: Relogio) =>
        new ObterFaturamentoMes(pedidos, relogio),
    },
    {
      provide: ListarPedidosCliente,
      inject: [CLIENTES, REPOSITORIO_PEDIDOS],
      useFactory: (clientes: Clientes, pedidos: RepositorioPedidos) =>
        new ListarPedidosCliente(clientes, pedidos),
    },
    {
      provide: ExcluirDadosCliente,
      inject: [
        CLIENTES,
        REPOSITORIO_PEDIDOS,
        CUPONS_PARA_PEDIDO,
        UNIDADE_TRABALHO,
        RELOGIO,
      ],
      useFactory: (
        clientes: Clientes,
        pedidos: RepositorioPedidos,
        cupons: CuponsParaPedido,
        unidade: UnidadeTrabalho,
        relogio: Relogio,
      ) => new ExcluirDadosCliente(clientes, pedidos, cupons, unidade, relogio),
    },
    {
      provide: ReaplicarExclusoes,
      inject: [
        CLIENTES,
        REPOSITORIO_PEDIDOS,
        CUPONS_PARA_PEDIDO,
        UNIDADE_TRABALHO,
        RELOGIO,
      ],
      useFactory: (
        clientes: Clientes,
        pedidos: RepositorioPedidos,
        cupons: CuponsParaPedido,
        unidade: UnidadeTrabalho,
        relogio: Relogio,
      ) => new ReaplicarExclusoes(clientes, pedidos, cupons, unidade, relogio),
    },
    {
      provide: RecusarPedido,
      inject: [MudancaNoPainel],
      useFactory: (mudanca: MudancaNoPainel) => new RecusarPedido(mudanca),
    },
    {
      provide: CancelarPedidoLoja,
      inject: [MudancaNoPainel],
      useFactory: (mudanca: MudancaNoPainel) => new CancelarPedidoLoja(mudanca),
    },
  ],
  exports: [PEDIDOS_PARA_ADMINISTRACAO],
})
export class PedidosModule {}
