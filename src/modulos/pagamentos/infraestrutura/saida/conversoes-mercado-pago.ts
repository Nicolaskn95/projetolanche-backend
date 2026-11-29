import type { SituacaoNoProvedor } from '../../aplicacao/portas/provedor-pix.porta';

/** Duração ISO 8601 em minutos inteiros (`expiration_time`), arredondando para cima. */
export function duracaoEmMinutos(deMs: number, ateMs: number): string {
  return `PT${Math.ceil((ateMs - deMs) / 60_000)}M`;
}

/**
 * Status da order no Mercado Pago para a situação da porta. Só o que a documentação confirma:
 * `action_required` (aguardando o PIX), `processed`/`accredited` (pago) e `refunded` (estornado).
 */
export function converterStatusOrder(
  status: string,
  detalhe: string | undefined,
): SituacaoNoProvedor {
  if (status === 'action_required') return 'pendente';
  if (status === 'refunded') return 'estornado';
  if (status === 'processed' && detalhe === 'accredited') return 'aprovado';
  return 'outra';
}
