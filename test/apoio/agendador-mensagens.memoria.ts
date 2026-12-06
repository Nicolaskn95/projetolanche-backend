import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { StatusPedido } from '../../src/contratos';
import type { AgendadorMensagens } from '../../src/modulos/pedidos/aplicacao/portas/agendador-mensagens.porta';

/** Guarda as mensagens agendadas, sem Redis; cada chamada vira uma entrada (a barreira da repetição é o `jobId`, no adaptador). */
export class AgendadorMensagensMemoria implements AgendadorMensagens {
  readonly mensagens: {
    tenantId: TenantId;
    pedidoId: string;
    status: StatusPedido;
    numeroPedido: number;
  }[] = [];

  /** Os pedidos com mensagem ao entregador agendada. */
  readonly mensagensEntregador: {
    tenantId: TenantId;
    pedidoId: string;
    numeroPedido: number;
  }[] = [];

  /** Os pedidos com aviso de cancelamento ao entregador agendado. */
  readonly avisosCancelamentoEntregador: {
    tenantId: TenantId;
    pedidoId: string;
    numeroPedido: number;
  }[] = [];

  agendarMensagemEntregadorCancelamento(
    tenantId: TenantId,
    pedidoId: string,
    numeroPedido: number,
  ): Promise<void> {
    this.avisosCancelamentoEntregador.push({
      tenantId,
      pedidoId,
      numeroPedido,
    });
    return Promise.resolve();
  }

  agendarMensagemEntregador(
    tenantId: TenantId,
    pedidoId: string,
    numeroPedido: number,
  ): Promise<void> {
    this.mensagensEntregador.push({ tenantId, pedidoId, numeroPedido });
    return Promise.resolve();
  }

  agendarMensagemStatus(
    tenantId: TenantId,
    pedidoId: string,
    status: StatusPedido,
    numeroPedido: number,
  ): Promise<void> {
    this.mensagens.push({ tenantId, pedidoId, status, numeroPedido });
    return Promise.resolve();
  }
}
