import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import {
  UNIDADE_TRABALHO,
  type UnidadeTrabalho,
} from '../../compartilhado/banco/unidade-trabalho.porta';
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
import { EntregasModule } from '../entregas/entregas.module';
import {
  ZONAS_ENTREGA,
  type ZonasEntrega,
} from '../entregas/aplicacao/portas/zonas-entrega.porta';
import { LojasModule } from '../lojas/lojas.module';
import {
  LOJAS_PARA_PEDIDO,
  type LojasParaPedido,
} from '../lojas/aplicacao/portas/lojas-para-pedido.porta';
import { AvancarStatusPedido } from './aplicacao/casos-de-uso/avancar-status-pedido.caso-de-uso';
import { CancelarPedidoCliente } from './aplicacao/casos-de-uso/cancelar-pedido-cliente.caso-de-uso';
import { CancelarPedidoLoja } from './aplicacao/casos-de-uso/cancelar-pedido-loja.caso-de-uso';
import { CriarPedido } from './aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { ListarPedidosPainel } from './aplicacao/casos-de-uso/listar-pedidos-painel.caso-de-uso';
import { ObterPedidoAcompanhamento } from './aplicacao/casos-de-uso/obter-pedido-acompanhamento.caso-de-uso';
import { RecusarPedido } from './aplicacao/casos-de-uso/recusar-pedido.caso-de-uso';
import { GravacaoPedido } from './aplicacao/gravacao-pedido';
import { MudancaNoPainel } from './aplicacao/mudanca-no-painel';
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
import { CanalAcompanhamentoSocketio } from './infraestrutura/entrada/canal-acompanhamento.socketio';
import { PedidosPainelControlador } from './infraestrutura/entrada/pedidos-painel.controlador';
import { PedidosPublicoControlador } from './infraestrutura/entrada/pedidos-publico.controlador';
import {
  contadoresEsquema,
  MODELO_CONTADORES,
} from './infraestrutura/saida/contadores.esquema';
import { NotificadorPedidosSocketio } from './infraestrutura/saida/notificador-pedidos.socketio';
import {
  MODELO_PEDIDOS,
  pedidosEsquema,
} from './infraestrutura/saida/pedidos.esquema';
import { RepositorioContadoresMongodb } from './infraestrutura/saida/repositorio-contadores.mongodb';
import { RepositorioPedidosMongodb } from './infraestrutura/saida/repositorio-pedidos.mongodb';

/**
 * Pedidos: criação pelo cliente final (fatia B17, RF03 a RF06, RNF10), acompanhamento e
 * cancelamento pelo cliente (fatia B18, RF17, RF19), Kanban, recusa e cancelamento pelo lojista
 * (fatia B19, RF09, RF26) e o tempo real: canal `/acompanhamento` e avisos pelo Socket.io
 * (fatia B20, RF09, RF17).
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
    ClientesModule,
    TempoRealModule,
  ],
  controllers: [PedidosPublicoControlador, PedidosPainelControlador],
  providers: [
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
        TOKENS_ALEATORIOS,
        RELOGIO,
      ],
      useFactory: (
        unidade: UnidadeTrabalho,
        contadores: RepositorioContadores,
        clientes: Clientes,
        pedidos: RepositorioPedidos,
        tokens: TokensAleatorios,
        relogio: Relogio,
      ) =>
        new GravacaoPedido(
          unidade,
          contadores,
          clientes,
          pedidos,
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
      ],
      useFactory: (
        resolucao: ResolucaoTenant,
        pedidos: RepositorioPedidos,
        lojas: LojasParaPedido,
        zonas: ZonasEntrega,
        cardapio: CardapioParaPedido,
        gravacao: GravacaoPedido,
        notificador: NotificadorPedidos,
      ) =>
        new CriarPedido(
          resolucao,
          pedidos,
          lojas,
          zonas,
          cardapio,
          gravacao,
          notificador,
        ),
    },
    {
      provide: ObterPedidoAcompanhamento,
      inject: [RESOLUCAO_TENANT, REPOSITORIO_PEDIDOS],
      useFactory: (resolucao: ResolucaoTenant, pedidos: RepositorioPedidos) =>
        new ObterPedidoAcompanhamento(resolucao, pedidos),
    },
    {
      provide: CancelarPedidoCliente,
      inject: [
        RESOLUCAO_TENANT,
        REPOSITORIO_PEDIDOS,
        RELOGIO,
        NOTIFICADOR_PEDIDOS,
      ],
      useFactory: (
        resolucao: ResolucaoTenant,
        pedidos: RepositorioPedidos,
        relogio: Relogio,
        notificador: NotificadorPedidos,
      ) => new CancelarPedidoCliente(resolucao, pedidos, relogio, notificador),
    },
    {
      provide: ListarPedidosPainel,
      inject: [REPOSITORIO_PEDIDOS, RELOGIO],
      useFactory: (pedidos: RepositorioPedidos, relogio: Relogio) =>
        new ListarPedidosPainel(pedidos, relogio),
    },
    {
      provide: MudancaNoPainel,
      inject: [REPOSITORIO_PEDIDOS, RELOGIO, NOTIFICADOR_PEDIDOS],
      useFactory: (
        pedidos: RepositorioPedidos,
        relogio: Relogio,
        notificador: NotificadorPedidos,
      ) => new MudancaNoPainel(pedidos, relogio, notificador),
    },
    {
      provide: AvancarStatusPedido,
      inject: [LOJAS_PARA_PEDIDO, MudancaNoPainel],
      useFactory: (lojas: LojasParaPedido, mudanca: MudancaNoPainel) =>
        new AvancarStatusPedido(lojas, mudanca),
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
})
export class PedidosModule {}
