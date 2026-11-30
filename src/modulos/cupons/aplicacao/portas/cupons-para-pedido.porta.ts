import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { AvaliacaoCupom } from '../../dominio/cupom';

/** O que o cliente informou sobre o pedido para conferir o cupom (seção 5.5). */
export interface PedidoParaCupom {
  /** Como digitado; a comparação é sem diferenciar maiúsculas. */
  readonly codigo: string;
  /** `null` quando ainda não informado: a conferência "um uso por cliente" fica de fora (seção 11.28). */
  readonly whatsapp: string | null;
  /** Subtotal em centavos, antes do desconto e sem a taxa. */
  readonly subtotal: number;
}

/** O cupom já avaliado no pedido, a reservar na transação da gravação (seção 11.29, passo 9). */
export interface ReservaDeCupom {
  readonly cupomId: string;
  readonly pedidoId: string;
  readonly whatsapp: string;
  readonly subtotal: number;
  /** O desconto calculado no passo 6a; a reserva reavalia e recusa se mudou. */
  readonly desconto: number;
}

export type ResultadoReserva =
  | { readonly tipo: 'reservado' }
  | { readonly tipo: 'invalido'; readonly mensagem: string };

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
  /**
   * Dentro da unidade de trabalho do pedido: relê e reavalia o cupom, soma o uso só se couber no
   * limite e grava a linha de `usos_cupom` (seção 11.29). Pedidos simultâneos não passam do limite.
   */
  reservar(
    tenantId: TenantId,
    reserva: ReservaDeCupom,
    instante: Date,
  ): Promise<ResultadoReserva>;
  /**
   * Dentro da unidade de trabalho da mudança para Recusado ou Cancelado: remove o uso do pedido e,
   * só se havia um, desconta do cupom. Cupom excluído ou uso já devolvido: nada a fazer, sem erro.
   */
  devolver(
    tenantId: TenantId,
    cupomId: string,
    pedidoId: string,
  ): Promise<void>;
  /**
   * Exclusão dos dados do cliente (RNF09, E7-2 a), dentro da unidade de trabalho: remove o WhatsApp
   * dos usos desses pedidos da loja. O uso e a contagem do cupom ficam.
   */
  anonimizarUsos(
    tenantId: TenantId,
    pedidoIds: readonly string[],
  ): Promise<void>;
}

export const CUPONS_PARA_PEDIDO = Symbol('CUPONS_PARA_PEDIDO');
