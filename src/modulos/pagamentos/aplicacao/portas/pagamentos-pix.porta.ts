import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type {
  CobrancaGerada,
  PagamentoPix,
  PagamentoPixNovo,
} from '../../dominio/pagamento-pix';

/** O que a criação do pedido pede ao provedor (seção 11.16, passo 8b). */
export interface PedidoDeCobranca {
  /** Centavos; o total do pedido. */
  readonly valor: number;
  /** Sem dado do cliente (RNF09). */
  readonly descricao: string;
  /** A chave de idempotência do pedido (RNF10). */
  readonly chaveIdempotencia: string;
}

/**
 * Porta oferecida pelo módulo pagamentos ao módulo pedidos (ARQUITETURA-BACKEND.md, seção 2.7). As
 * operações seguintes (confirmação, expiração e estorno) entram nas fatias B24 a B26.
 */
export interface PagamentosPix {
  /**
   * Cria a cobrança no provedor, fora da transação, com as credenciais válidas da loja. Loja sem
   * conexão ou com as credenciais recusadas: PIX_INDISPONIVEL; provedor fora ou lento:
   * PROVEDOR_PIX_INDISPONIVEL.
   */
  gerarCobranca(
    tenantId: TenantId,
    pedido: PedidoDeCobranca,
  ): Promise<CobrancaGerada>;
  /**
   * Dentro da unidade de trabalho: reserva a conexão da loja com a conta da cobrança e grava o
   * pagamento `pendente`. `false`: a loja não tem mais essa conta (desconectou ou trocou de conta
   * depois da cobrança) e nada foi gravado; quem chama desfaz a unidade (seção 11.15).
   */
  registrar(tenantId: TenantId, pagamento: PagamentoPixNovo): Promise<boolean>;
  /** O pagamento do pedido da loja; `null` sem pagamento ou pedido de outra loja (RNF14). */
  buscarPorPedido(
    tenantId: TenantId,
    pedidoId: string,
  ): Promise<PagamentoPix | null>;
}

export const PAGAMENTOS_PIX = Symbol('PAGAMENTOS_PIX');
