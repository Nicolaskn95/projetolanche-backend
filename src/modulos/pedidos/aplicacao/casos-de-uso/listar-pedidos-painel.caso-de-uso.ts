import type { ListaPedidosPainel } from '../../../../contratos';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { filtroKanban } from '../../dominio/kanban';
import { pedidoPainelDe } from '../pedido-painel';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/** Lista do Kanban (RF09, seção 5.1): em andamento e os concluídos de hoje no fuso da loja (E2-3). */
export class ListarPedidosPainel {
  constructor(
    private readonly pedidos: RepositorioPedidos,
    private readonly relogio: Relogio,
  ) {}

  async executar(tenantId: TenantId): Promise<ListaPedidosPainel> {
    const lista = await this.pedidos.listarKanban(
      tenantId,
      filtroKanban(this.relogio.agora()),
    );
    return { pedidos: lista.map(pedidoPainelDe) };
  }
}
