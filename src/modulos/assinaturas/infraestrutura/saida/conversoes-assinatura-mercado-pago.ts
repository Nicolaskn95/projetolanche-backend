import type {
  SituacaoCobranca,
  SituacaoNoMercadoPago,
} from '../../aplicacao/portas/cobranca-assinatura.porta';

/** Status da assinatura (`preapproval`) no Mercado Pago, os quatro que a documentação traz. */
export const STATUS_PREAPPROVAL = [
  'pending',
  'authorized',
  'paused',
  'cancelled',
] as const;
export type StatusPreapproval = (typeof STATUS_PREAPPROVAL)[number];

const SITUACAO_POR_STATUS = {
  pending: 'aguardando_autorizacao',
  authorized: 'autorizada',
  paused: 'pausada',
  cancelled: 'cancelada',
} as const satisfies Record<StatusPreapproval, SituacaoNoMercadoPago>;

export function converterStatusPreapproval(
  status: StatusPreapproval,
): SituacaoNoMercadoPago {
  return SITUACAO_POR_STATUS[status];
}

const STATUS_PAGAMENTO_PENDENTE = new Set(['pending', 'in_process']);

/**
 * Situação de uma cobrança (`authorized_payment`) pelo pagamento dela: `approved` é aprovada,
 * `rejected` recusada; sem pagamento ainda, ou em processamento, pendente; o resto, outra.
 */
export function converterStatusCobranca(
  statusPagamento: string | undefined,
): SituacaoCobranca {
  if (statusPagamento === 'approved') return 'aprovada';
  if (statusPagamento === 'rejected') return 'recusada';
  if (statusPagamento === undefined) return 'pendente';
  return STATUS_PAGAMENTO_PENDENTE.has(statusPagamento) ? 'pendente' : 'outra';
}

/** Centavos para o valor em reais da API de assinaturas, que é um número (`transaction_amount: 49.9`). */
export function centavosParaValorAssinatura(centavos: number): number {
  return centavos / 100;
}
