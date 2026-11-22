import type { PedidoPublico } from '../../../../contratos';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import { comPagamento, type LeituraPagamentos } from '../pagamento-do-pedido';
import { pedidoDoAcompanhamento } from '../pedido-do-acompanhamento';
import { pedidoPublicoDe } from '../pedido-publico';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/**
 * Página de acompanhamento (RF17): status, itens, total e previsão, sem dados pessoais (RNF08), e o
 * PIX a pagar enquanto o pedido aguarda o pagamento (RF06).
 */
export class ObterPedidoAcompanhamento {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly pedidos: RepositorioPedidos,
    private readonly pagamentos: LeituraPagamentos,
  ) {}

  async executar(
    slug: string,
    tokenAcompanhamento: string,
  ): Promise<PedidoPublico> {
    const { tenantId, pedido } = await pedidoDoAcompanhamento(
      this.resolucao,
      this.pedidos,
      slug,
      tokenAcompanhamento,
    );
    const { pagamento } = await comPagamento(this.pagamentos, tenantId, pedido);
    return pedidoPublicoDe(pedido, pagamento);
  }
}
