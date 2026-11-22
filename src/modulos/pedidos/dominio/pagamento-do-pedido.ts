import type {
  ProvedorPix,
  SituacaoPagamentoPix,
  StatusPedido,
} from '../../../contratos';

/** O pagamento PIX do pedido, no que as saídas mostram (seção 11.16, "Saídas"). */
export interface PagamentoPixDoPedido {
  readonly provedor: ProvedorPix;
  readonly situacao: SituacaoPagamentoPix;
  readonly copiaECola: string;
  readonly expiraEm: Date;
}

/** O QR Code que o cliente paga (RF06). */
export type PixParaCliente = Pick<
  PagamentoPixDoPedido,
  'copiaECola' | 'expiraEm'
>;

/**
 * O cliente só vê o Copia e Cola com o pedido em `aguardando_pagamento` e o pagamento `pendente`
 * (seção 11.16): pago, expirado ou cancelado, não há mais o que pagar.
 */
export function pixParaCliente(
  status: StatusPedido,
  pagamento: PagamentoPixDoPedido | null,
): PixParaCliente | null {
  if (status !== 'aguardando_pagamento' || pagamento?.situacao !== 'pendente') {
    return null;
  }
  return { copiaECola: pagamento.copiaECola, expiraEm: pagamento.expiraEm };
}

/** Descrição da cobrança no provedor: só o nome da loja, sem dado do cliente (seção 11.16, passo 8b). */
export function descricaoDaCobranca(nomeLoja: string): string {
  return `Pedido na ${nomeLoja}`;
}
