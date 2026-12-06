import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { AgendadorCancelamento } from '../../src/modulos/pedidos/aplicacao/portas/agendador-cancelamento.porta';

/** Guarda os cancelamentos automáticos agendados, sem Redis. */
export class AgendadorCancelamentoMemoria implements AgendadorCancelamento {
  readonly cancelamentos: {
    tenantId: TenantId;
    pedidoId: string;
    limiteAceiteEm: Date;
    numeroPedido: number;
  }[] = [];

  /** Chamado a cada agendamento; o teste o usa para ver se ele ocorre fora da transação. */
  aoAgendar: () => void = () => undefined;

  agendarCancelamento(
    tenantId: TenantId,
    pedidoId: string,
    limiteAceiteEm: Date,
    numeroPedido: number,
  ): Promise<void> {
    this.aoAgendar();
    this.cancelamentos.push({
      tenantId,
      pedidoId,
      limiteAceiteEm,
      numeroPedido,
    });
    return Promise.resolve();
  }
}
