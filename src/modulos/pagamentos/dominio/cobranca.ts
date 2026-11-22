import { MINUTOS_EXPIRACAO_PIX } from '../../../contratos';

const MS_POR_MINUTO = 60_000;

/**
 * Chave de idempotência da cobrança no provedor (seção 11.16, passo 8b): a do pedido mais o total,
 * para a repetição com o mesmo carrinho devolver a mesma cobrança e um carrinho alterado gerar
 * outra (RNF10).
 */
export const chaveIdempotenciaCobranca = (
  chaveIdempotencia: string,
  total: number,
): string => [chaveIdempotencia, total].join('-');

/** Validade pedida ao provedor: o instante da criação mais 15 minutos (seção 5.4). */
export function expiracaoDaCobranca(agora: Date): Date {
  return new Date(agora.getTime() + MINUTOS_EXPIRACAO_PIX * MS_POR_MINUTO);
}

/** Chave de idempotência do estorno no provedor (seção 11.19, passo 2): repetir o job não estorna duas vezes. */
export const chaveIdempotenciaEstorno = (pagamentoId: string): string =>
  `estorno-${pagamentoId}`;
