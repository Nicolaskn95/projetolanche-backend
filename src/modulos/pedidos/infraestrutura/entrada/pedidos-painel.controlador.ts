import { Controller } from '@nestjs/common';

import {
  rotaAvancarStatusPedido,
  rotaCancelarPedidoLoja,
  rotaContarEntregasPorEntregador,
  rotaObterFaturamentoMes,
  rotaListarEstornosPix,
  rotaListarCanceladosAutomaticamente,
  rotaListarPedidosPainel,
  rotaRecusarPedido,
  type AvancarStatusPedidoEntrada,
  type ContagemEntregasPeriodo,
  type FaturamentoMes,
  type ObterFaturamentoEntrada,
  type ContarEntregasPorEntregadorEntrada,
  type ListaEstornosPix,
  type ListaCanceladosAutomaticamente,
  type ListaPedidosPainel,
  type MotivoPedidoEntrada,
  type ParametrosPedidoPainel,
  type PedidoPainel,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { AvancarStatusPedido } from '../../aplicacao/casos-de-uso/avancar-status-pedido.caso-de-uso';
import { CancelarPedidoLoja } from '../../aplicacao/casos-de-uso/cancelar-pedido-loja.caso-de-uso';
import { ObterFaturamentoMes } from '../../aplicacao/casos-de-uso/obter-faturamento-mes.caso-de-uso';
import { ContarEntregasPorEntregador } from '../../aplicacao/casos-de-uso/contar-entregas-por-entregador.caso-de-uso';
import { ListarCanceladosAutomaticamente } from '../../aplicacao/casos-de-uso/listar-cancelados-automaticamente.caso-de-uso';
import { ListarEstornosPix } from '../../aplicacao/casos-de-uso/listar-estornos-pix.caso-de-uso';
import { ListarPedidosPainel } from '../../aplicacao/casos-de-uso/listar-pedidos-painel.caso-de-uso';
import { RecusarPedido } from '../../aplicacao/casos-de-uso/recusar-pedido.caso-de-uso';

/**
 * Kanban do painel (RF09), recusa e cancelamento (RF26) e contagem de entregas (RF28). A loja é sempre a do token de acesso;
 * pedido de outra loja responde PEDIDO_NAO_ENCONTRADO (RNF14).
 */
@Controller()
export class PedidosPainelControlador {
  constructor(
    private readonly listarPedidos: ListarPedidosPainel,
    private readonly listarEstornos: ListarEstornosPix,
    private readonly listarCancelados: ListarCanceladosAutomaticamente,
    private readonly avancarStatus: AvancarStatusPedido,
    private readonly recusarPedido: RecusarPedido,
    private readonly cancelarPedido: CancelarPedidoLoja,
    private readonly contarEntregas: ContarEntregasPorEntregador,
    private readonly obterFaturamento: ObterFaturamentoMes,
  ) {}

  @Rota(rotaListarPedidosPainel)
  listar(@TenantAtual() tenantId: TenantId): Promise<ListaPedidosPainel> {
    return this.listarPedidos.executar(tenantId);
  }

  @Rota(rotaListarEstornosPix)
  listarEstornosPix(
    @TenantAtual() tenantId: TenantId,
  ): Promise<ListaEstornosPix> {
    return this.listarEstornos.executar(tenantId);
  }

  @Rota(rotaListarCanceladosAutomaticamente)
  listarCanceladosAutomaticamente(
    @TenantAtual() tenantId: TenantId,
  ): Promise<ListaCanceladosAutomaticamente> {
    return this.listarCancelados.executar(tenantId);
  }

  @Rota(rotaAvancarStatusPedido)
  avancar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAvancarStatusPedido, 'parametros')
    { pedidoId }: ParametrosPedidoPainel,
    @Entrada(rotaAvancarStatusPedido, 'corpo')
    { status, entregadorId }: AvancarStatusPedidoEntrada,
  ): Promise<PedidoPainel> {
    return this.avancarStatus.executar(
      tenantId,
      pedidoId,
      status,
      entregadorId ?? null,
    );
  }

  /** Atendida aqui, e não em `entregadores`, para o módulo não importar `pedidos` (seção 2.8). */
  @Rota(rotaContarEntregasPorEntregador)
  contarEntregasPorEntregador(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaContarEntregasPorEntregador, 'consulta')
    periodo: ContarEntregasPorEntregadorEntrada,
  ): Promise<ContagemEntregasPeriodo> {
    return this.contarEntregas.executar(tenantId, periodo);
  }

  @Rota(rotaObterFaturamentoMes)
  faturamento(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaObterFaturamentoMes, 'consulta')
    consulta: ObterFaturamentoEntrada,
  ): Promise<FaturamentoMes> {
    return this.obterFaturamento.executar(tenantId, consulta);
  }

  @Rota(rotaRecusarPedido)
  recusar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaRecusarPedido, 'parametros')
    { pedidoId }: ParametrosPedidoPainel,
    @Entrada(rotaRecusarPedido, 'corpo') { motivo }: MotivoPedidoEntrada,
  ): Promise<PedidoPainel> {
    return this.recusarPedido.executar(tenantId, pedidoId, motivo);
  }

  @Rota(rotaCancelarPedidoLoja)
  cancelar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaCancelarPedidoLoja, 'parametros')
    { pedidoId }: ParametrosPedidoPainel,
    @Entrada(rotaCancelarPedidoLoja, 'corpo') { motivo }: MotivoPedidoEntrada,
  ): Promise<PedidoPainel> {
    return this.cancelarPedido.executar(tenantId, pedidoId, motivo);
  }
}
