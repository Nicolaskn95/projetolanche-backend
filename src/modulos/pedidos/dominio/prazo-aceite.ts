import type { PrazoAceiteMinutos } from '../../../contratos';

const MILISSEGUNDOS_MINUTO = 60_000;

/** O que se grava quando o pedido entra em `novo` (RF37, seção 5.7). */
export interface PrazoDeAceite {
  readonly prazoAceiteMinutos: PrazoAceiteMinutos;
  readonly limiteAceiteEm: Date;
}

/**
 * Prazo vigente na entrada em `novo`: o limite é a entrada mais os minutos da loja naquele instante.
 * No PIX, a entrada é a confirmação do pagamento; o tempo aguardando não conta.
 */
export function prazoDeAceiteDe(
  entradaEm: Date,
  minutos: PrazoAceiteMinutos,
): PrazoDeAceite {
  return {
    prazoAceiteMinutos: minutos,
    limiteAceiteEm: new Date(
      entradaEm.getTime() + minutos * MILISSEGUNDOS_MINUTO,
    ),
  };
}
