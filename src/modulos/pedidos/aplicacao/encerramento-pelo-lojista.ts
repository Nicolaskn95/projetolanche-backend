import type { PedidoPainel } from '../../../contratos';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import {
  encerramentoPeloLojista,
  type Encerramento,
} from '../dominio/mudanca-status';
import type { MudancaNoPainel } from './mudanca-no-painel';

/** Recusa e cancelamento pelo lojista, com o motivo enviado ao cliente (RF26). */
export abstract class EncerramentoPeloLojista {
  protected abstract readonly destino: Encerramento;

  constructor(private readonly mudanca: MudancaNoPainel) {}

  executar(
    tenantId: TenantId,
    pedidoId: string,
    motivo: string,
  ): Promise<PedidoPainel> {
    return this.mudanca.encerrar(tenantId, pedidoId, (pedido, em) =>
      encerramentoPeloLojista(pedido, this.destino, motivo, em),
    );
  }
}
