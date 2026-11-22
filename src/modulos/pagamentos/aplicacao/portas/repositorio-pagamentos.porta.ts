import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type {
  PagamentoPix,
  PagamentoPixNovo,
} from '../../dominio/pagamento-pix';

/** Coleção `pagamentos` (ARQUITETURA-BANCO.md, seção 4.11); toda operação exige o `tenantId`. */
export interface RepositorioPagamentos {
  /** Grava o pagamento na situação inicial, `pendente`. */
  inserir(tenantId: TenantId, pagamento: PagamentoPixNovo): Promise<void>;
  /** `null` se o pedido não tem pagamento nessa loja. */
  buscarPorPedido(
    tenantId: TenantId,
    pedidoId: string,
  ): Promise<PagamentoPix | null>;
}

export const REPOSITORIO_PAGAMENTOS = Symbol('REPOSITORIO_PAGAMENTOS');
