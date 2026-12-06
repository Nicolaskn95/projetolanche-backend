import type { ListaCanceladosAutomaticamente } from '../../../../contratos';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { inicioDoDia } from '../../dominio/tempo-pedido';
import { comPagamento, type LeituraPagamentos } from '../pagamento-do-pedido';
import { pedidoPainelDe } from '../pedido-painel';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/**
 * Lista "Cancelados automaticamente" (RF38, seção 11.19): os pedidos cancelados por falta de
 * resposta da loja (RF37), de qualquer forma de pagamento, desde 00:00 de hoje no fuso da loja
 * (R3-6 a), do cancelamento mais recente ao mais antigo.
 */
export class ListarCanceladosAutomaticamente {
  constructor(
    private readonly pedidos: RepositorioPedidos,
    private readonly relogio: Relogio,
    private readonly pagamentos: LeituraPagamentos,
  ) {}

  async executar(tenantId: TenantId): Promise<ListaCanceladosAutomaticamente> {
    const lista = await this.pedidos.listarCanceladosAutomaticamenteDesde(
      tenantId,
      inicioDoDia(this.relogio.agora()),
    );
    const comPagamentos = await Promise.all(
      lista.map((pedido) => comPagamento(this.pagamentos, tenantId, pedido)),
    );
    return {
      pedidos: comPagamentos.map(({ pedido, pagamento }) =>
        pedidoPainelDe(pedido, pagamento),
      ),
    };
  }
}
