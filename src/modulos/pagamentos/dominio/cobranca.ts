import { MINUTOS_EXPIRACAO_PIX } from '../../../contratos';

const MS_POR_MINUTO = 60_000;

/**
 * Minuto a mais no vencimento enviado ao provedor (seção 11.16): o Mercado Pago só aceita de 30
 * minutos em diante a partir da emissão, que vem depois do nosso relógio. Pagamento nesse minuto
 * cai no pagamento tardio (seção 11.17, passo 5).
 */
export const MINUTOS_MARGEM_PROVEDOR_PIX = 1;

/**
 * Chave de idempotência da cobrança no provedor (seção 11.16, passo 8b): a do pedido mais o total,
 * para a repetição com o mesmo carrinho devolver a mesma cobrança e um carrinho alterado gerar
 * outra (RNF10).
 */
export const chaveIdempotenciaCobranca = (
  chaveIdempotencia: string,
  total: number,
): string => [chaveIdempotencia, total].join('-');

/** Fim da validade do pedido e do pagamento gravado: o instante da criação mais 30 minutos (seção 5.4). */
export function expiracaoDaCobranca(agora: Date): Date {
  return new Date(agora.getTime() + MINUTOS_EXPIRACAO_PIX * MS_POR_MINUTO);
}

/** O `date_of_expiration` enviado ao provedor: o `expiraEm` do pedido mais a margem. */
export function vencimentoNoProvedor(expiraEm: Date): Date {
  return new Date(
    expiraEm.getTime() + MINUTOS_MARGEM_PROVEDOR_PIX * MS_POR_MINUTO,
  );
}

/** Chave de idempotência do estorno no provedor (seção 11.19, passo 2): repetir o job não estorna duas vezes. */
export const chaveIdempotenciaEstorno = (pagamentoId: string): string =>
  `estorno-${pagamentoId}`;
