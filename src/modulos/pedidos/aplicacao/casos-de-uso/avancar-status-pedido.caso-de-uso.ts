import type { PedidoPainel } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { LojasParaPedido } from '../../../lojas/aplicacao/portas/lojas-para-pedido.porta';
import {
  avancoPeloLojista,
  type DestinoAvanco,
} from '../../dominio/mudanca-status';
import type { MudancaNoPainel } from '../mudanca-no-painel';

/**
 * O lojista avança o pedido (RF09). Os tempos estimados são lidos da loja agora, para a previsão
 * gravada na confirmação não mudar se a loja mudar o tempo depois (RF17, E2-2).
 */
export class AvancarStatusPedido {
  constructor(
    private readonly lojas: LojasParaPedido,
    private readonly mudanca: MudancaNoPainel,
  ) {}

  async executar(
    tenantId: TenantId,
    pedidoId: string,
    destino: DestinoAvanco,
  ): Promise<PedidoPainel> {
    const tempos = await this.lojas.obter(tenantId);
    return this.mudanca.mudar(tenantId, pedidoId, (pedido, em) =>
      avancoPeloLojista(pedido, destino, em, tempos),
    );
  }
}
