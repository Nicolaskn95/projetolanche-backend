import type { SituacaoPagamentoPix } from '../../../contratos';
import type { PagamentoConsultado } from './pagamento-pix';

/** O que fazer com o pagamento depois de consultar o provedor (seção 11.17, passo 3). */
export type DecisaoPagamento =
  'confirmar' | 'estornar_tardio' | 'valor_divergente' | 'nada';

type SeAprovado = Exclude<DecisaoPagamento, 'valor_divergente'>;

/**
 * A tabela da seção 11.17, por situação local, para o provedor dizendo `aprovado` com o valor
 * cobrado: pendente confirma; expirado e cancelado são pagamento tardio (seção 5.4); o resto é
 * notificação repetida (RNF10).
 */
const SE_APROVADO: Record<SituacaoPagamentoPix, SeAprovado> = {
  pendente: 'confirmar',
  expirado: 'estornar_tardio',
  cancelado: 'estornar_tardio',
  aprovado: 'nada',
  estorno_pendente: 'nada',
  estornado: 'nada',
  estorno_falhou: 'nada',
};

/**
 * Decide, sem tocar em nada, o que a consulta ao provedor pede (seção 11.17). Aprovado com outro
 * valor que o cobrado nunca confirma: com o pagamento ainda `pendente` só avisa a divergência; com
 * o pagamento `expirado` ou `cancelado` estorna como pagamento tardio, com o valor que o provedor
 * recebeu (E3-7 b, seção 12.7).
 */
export function decidirPagamentoConsultado(
  situacaoLocal: SituacaoPagamentoPix,
  consultado: PagamentoConsultado,
  valorCobrado: number,
): DecisaoPagamento {
  if (consultado.situacao !== 'aprovado') return 'nada';
  const seAprovado = SE_APROVADO[situacaoLocal];
  if (seAprovado === 'nada') return 'nada';
  if (consultado.valor === valorCobrado || seAprovado === 'estornar_tardio') {
    return seAprovado;
  }
  return 'valor_divergente';
}
