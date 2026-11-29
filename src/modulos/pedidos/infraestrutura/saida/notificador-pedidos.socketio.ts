import { Logger } from '@nestjs/common';

import {
  eventoPedidoAtualizadoAcompanhamento,
  eventoPedidoAtualizadoPainel,
  eventoPedidoRecebido,
  type DefinicaoEventoTempoReal,
} from '../../../../contratos';
import type { EmissorTempoReal } from '../../../../compartilhado/tempo-real/emissor-tempo-real.porta';
import {
  salaDaLoja,
  salaDoPedido,
} from '../../../../compartilhado/tempo-real/salas';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { NotificadorPedidos } from '../../aplicacao/portas/notificador-pedidos.porta';
import { pedidoPainelDe } from '../../aplicacao/pedido-painel';
import { pedidoPublicoDe } from '../../aplicacao/pedido-publico';
import type { PagamentoPixDoPedido } from '../../dominio/pagamento-do-pedido';
import type { Pedido } from '../../dominio/pedido';
import { registrarErro } from '../../../../compartilhado/observabilidade/registrar-erro';

const registro = new Logger('NotificadorPedidos');

/**
 * Avisos dos pedidos pelo Socket.io (ARQUITETURA.md, seção 11.12): a carga é montada com os mesmos
 * conversores das rotas. Não lança: uma falha vira log de erro e o pedido segue (RNF02); cada
 * emissão falha sozinha, para o painel e o acompanhamento não dependerem um do outro.
 */
export class NotificadorPedidosSocketio implements NotificadorPedidos {
  constructor(private readonly emissor: EmissorTempoReal) {}

  pedidoRecebido(
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido | null,
  ): void {
    this.avisarPainel(eventoPedidoRecebido, tenantId, pedido, pagamento);
  }

  pedidoAtualizado(
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido | null,
  ): void {
    this.avisarPainel(
      eventoPedidoAtualizadoPainel,
      tenantId,
      pedido,
      pagamento,
    );
    this.avisarAcompanhamento(pedido, pagamento);
  }

  pagamentoConfirmado(
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido,
  ): void {
    this.pedidoRecebido(tenantId, pedido, pagamento);
    this.avisarAcompanhamento(pedido, pagamento);
  }

  private avisarPainel(
    evento: DefinicaoEventoTempoReal,
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido | null,
  ): void {
    this.emitir(evento, salaDaLoja(tenantId), {
      pedido: pedidoPainelDe(pedido, pagamento),
    });
  }

  private avisarAcompanhamento(
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido | null,
  ): void {
    this.emitir(eventoPedidoAtualizadoAcompanhamento, salaDoPedido(pedido.id), {
      pedido: pedidoPublicoDe(pedido, pagamento),
    });
  }

  private emitir(
    evento: DefinicaoEventoTempoReal,
    sala: string,
    carga: unknown,
  ): void {
    try {
      this.emissor.emitir(evento.canal, sala, evento.nome, carga);
    } catch (erro) {
      registrarErro(
        registro,
        `Falha ao avisar ${evento.nome} em ${evento.canal}.`,
        erro,
      );
    }
  }
}
