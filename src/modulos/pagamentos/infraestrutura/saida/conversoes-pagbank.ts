import { z } from 'zod';

import type { SituacaoNoProvedor } from '../../aplicacao/portas/provedor-pix.porta';

/**
 * Situação da cobrança no PagBank para a da porta. Só o que a documentação confirma: `PAID` (pago),
 * `WAITING` (aguardando o PIX) e `CANCELED` com valor devolvido (estorno integral). O resto,
 * inclusive o cancelamento automático na expiração, é `outra`.
 */
export function converterSituacaoPagBank(
  status: string,
  valorEstornado: number,
): SituacaoNoProvedor {
  if (status === 'PAID') return 'aprovado';
  if (status === 'WAITING') return 'pendente';
  if (status === 'CANCELED' && valorEstornado > 0) return 'estornado';
  return 'outra';
}

const notificacaoSchema = z.object({ id: z.string().startsWith('ORDE_') });

/** O identificador do pedido no corpo da notificação; nenhum outro campo é lido. */
export function idPedidoDaNotificacao(
  corpoBruto: Uint8Array,
): string | undefined {
  try {
    const corpo: unknown = JSON.parse(Buffer.from(corpoBruto).toString('utf8'));
    const lido = notificacaoSchema.safeParse(corpo);
    return lido.success ? lido.data.id : undefined;
  } catch {
    return undefined;
  }
}
