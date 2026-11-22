import type { PedidoPublico } from '../../../../contratos';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import { clienteNaoPodeCancelar } from '../../dominio/erros-pedido';
import {
  cancelamentoPeloCliente,
  comMudanca,
} from '../../dominio/mudanca-status';
import { comPagamento, type LeituraPagamentos } from '../pagamento-do-pedido';
import { pedidoDoAcompanhamento } from '../pedido-do-acompanhamento';
import { pedidoPublicoDe } from '../pedido-publico';
import type { NotificadorPedidos } from '../portas/notificador-pedidos.porta';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/**
 * O cliente cancela o pedido (RF19), só antes da confirmação, pela mudança de status atômica da
 * seção 11.11 do ARQUITETURA.md: se a loja mudou o pedido entre a leitura e a gravação, nada é
 * gravado e a resposta é TRANSICAO_STATUS_INVALIDA. O aviso sai uma vez, depois da gravação.
 */
export class CancelarPedidoCliente {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly pedidos: RepositorioPedidos,
    private readonly relogio: Relogio,
    private readonly notificador: NotificadorPedidos,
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
    const mudanca = cancelamentoPeloCliente(pedido, this.relogio.agora());
    if (!(await this.pedidos.mudarStatus(tenantId, pedido.id, mudanca))) {
      throw clienteNaoPodeCancelar();
    }
    const cancelado = comMudanca(pedido, mudanca);
    const { pagamento } = await comPagamento(
      this.pagamentos,
      tenantId,
      cancelado,
    );
    this.notificador.pedidoAtualizado(tenantId, cancelado, pagamento);
    return pedidoPublicoDe(cancelado, pagamento);
  }
}
