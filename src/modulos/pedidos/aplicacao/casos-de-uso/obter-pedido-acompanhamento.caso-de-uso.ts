import type { PedidoPublico } from '../../../../contratos';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import { pedidoDoAcompanhamento } from '../pedido-do-acompanhamento';
import { pedidoPublicoDe } from '../pedido-publico';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/** Página de acompanhamento (RF17): status, itens, total e previsão, sem dados pessoais (RNF08). */
export class ObterPedidoAcompanhamento {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly pedidos: RepositorioPedidos,
  ) {}

  async executar(
    slug: string,
    tokenAcompanhamento: string,
  ): Promise<PedidoPublico> {
    const { pedido } = await pedidoDoAcompanhamento(
      this.resolucao,
      this.pedidos,
      slug,
      tokenAcompanhamento,
    );
    return pedidoPublicoDe(pedido);
  }
}
