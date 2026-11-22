import type { ListaEstornosPix } from '../../../../contratos';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { pedidoComEstornoPix } from '../../dominio/estorno-pix';
import { inicioDoDia } from '../../dominio/tempo-pedido';
import type { PagamentosPix } from '../../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import { pedidoPainelDe } from '../pedido-painel';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/**
 * Lista "Estornos de hoje" (RF26, E3-5 b, seção 11.19): os pedidos recusados e cancelados com PIX
 * cujo estorno foi pedido desde 00:00 de hoje no fuso da loja, do estorno mais recente ao mais
 * antigo, cada um com a situação do estorno.
 */
export class ListarEstornosPix {
  constructor(
    private readonly pedidos: RepositorioPedidos,
    private readonly relogio: Relogio,
    private readonly pagamentos: Pick<PagamentosPix, 'listarEstornosDesde'>,
  ) {}

  async executar(tenantId: TenantId): Promise<ListaEstornosPix> {
    const estornos = await this.pagamentos.listarEstornosDesde(
      tenantId,
      inicioDoDia(this.relogio.agora()),
    );
    const doTenant = await this.pedidos.listarPorIds(
      tenantId,
      estornos.map(({ pedidoId }) => pedidoId),
    );
    const porId = new Map(doTenant.map((pedido) => [pedido.id, pedido]));
    return {
      pedidos: estornos.flatMap((pagamento) => {
        const pedido = porId.get(pagamento.pedidoId);
        return pedido !== undefined && pedidoComEstornoPix(pedido)
          ? [pedidoPainelDe(pedido, pagamento)]
          : [];
      }),
    };
  }
}
