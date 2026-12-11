import { verify } from 'node:crypto';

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

/** As assinaturas do cabeçalho: uma, várias separadas por vírgula (troca de chave) ou em lista. */
function assinaturasDe(cabecalho: string | string[] | undefined): string[] {
  return [cabecalho]
    .flat()
    .flatMap((valor) => (typeof valor === 'string' ? valor.split(',') : []))
    .map((valor) => valor.replace(/[\s[\]"']/g, ''))
    .filter((valor) => valor !== '');
}

/**
 * Confere a assinatura da notificação do PagBank: ECDSA SHA-256 sobre os bytes exatos do corpo,
 * assinatura em Base64 e chave pública X.509 (DER) em Base64. Vale se qualquer assinatura do
 * cabeçalho confere com a chave (RNF08).
 */
export function assinaturaPagBankValida(entrada: {
  readonly chavePublica: string;
  readonly assinatura: string | string[] | undefined;
  readonly corpoBruto: Uint8Array;
}): boolean {
  const chave = {
    key: Buffer.from(entrada.chavePublica, 'base64'),
    format: 'der',
    type: 'spki',
  } as const;
  return assinaturasDe(entrada.assinatura).some((assinatura) => {
    try {
      return verify(
        'sha256',
        entrada.corpoBruto,
        chave,
        Buffer.from(assinatura, 'base64'),
      );
    } catch {
      return false;
    }
  });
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
