import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { AvaliacaoCupom } from '../../dominio/cupom';

/** O que o cliente informou sobre o pedido para conferir o cupom (seção 5.5). */
export interface PedidoParaCupom {
  /** Como digitado; a comparação é sem diferenciar maiúsculas. */
  readonly codigo: string;
  /** `null` quando ainda não informado; a conferência "um uso por cliente" entra em B40. */
  readonly whatsapp: string | null;
  /** Subtotal em centavos, antes do desconto e sem a taxa. */
  readonly subtotal: number;
}

/**
 * Porta do módulo cupons para o checkout e para a criação do pedido (ARQUITETURA-BACKEND.md,
 * seção 2.9). Não lança por erro esperado: cupom que não vale volta como `invalido`.
 */
export interface CuponsParaPedido {
  avaliar(
    tenantId: TenantId,
    pedido: PedidoParaCupom,
    instante: Date,
  ): Promise<AvaliacaoCupom>;
}

export const CUPONS_PARA_PEDIDO = Symbol('CUPONS_PARA_PEDIDO');
