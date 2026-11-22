import type { SituacaoPagamentoPix } from '../../../contratos';

/**
 * Uma mudança de situação do pagamento. `de` é a situação lida: a gravação só vale se o pagamento
 * ainda estiver nela (atualização condicional, seção 4.11 do banco).
 */
export interface MudancaDeSituacao {
  readonly de: SituacaoPagamentoPix;
  readonly para: SituacaoPagamentoPix;
  readonly em: Date;
}

/** O campo de data que cada situação preenche ao ser alcançada (seção 4.11 do banco). */
const CAMPO_DA_DATA = {
  aprovado: 'aprovadoEm',
  estorno_pendente: 'estornoSolicitadoEm',
  estornado: 'estornadoEm',
  estorno_falhou: 'estornoFalhouEm',
} as const;

type SituacaoComData = keyof typeof CAMPO_DA_DATA;
export type CampoDaData = (typeof CAMPO_DA_DATA)[SituacaoComData];

/** `expirado`, `cancelado` e `pendente` não têm campo de data. */
export function datasDaSituacao(
  para: SituacaoPagamentoPix,
  em: Date,
): Partial<Record<CampoDaData, Date>> {
  if (!(para in CAMPO_DA_DATA)) return {};
  return { [CAMPO_DA_DATA[para as SituacaoComData]]: em };
}
