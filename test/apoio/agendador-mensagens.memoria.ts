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
