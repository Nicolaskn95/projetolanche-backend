import type {
  PagamentoPedidoEntrada,
  ProvedorPix,
  SituacaoPagamentoPix,
  StatusPedido,
} from '../../../contratos';

/** O CPF da forma `pix` da entrada (R5-5); `null` nas outras formas e sem CPF. Só em trânsito (S5-11). */
export function cpfDaEntrada(entrada: {
  readonly pagamento: PagamentoPedidoEntrada;
}): string | null | undefined {
  const { pagamento } = entrada;
  return pagamento.forma === 'pix' ? pagamento.cpf : null;
}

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

/** A mudança de situação do pagamento: `de` é a lida, a gravação só vale se ainda for essa. */
export interface DestinoDoPagamento {
  readonly de: SituacaoPagamentoPix;
  readonly para: SituacaoPagamentoPix;
}

/**
 * O que acontece com o pagamento PIX quando o pedido é recusado ou cancelado (seção 5.4 e RF26):
 * antes do pagamento (`aguardando_pagamento`), a cobrança aberta é cancelada (`pendente` vai para
 * `cancelado`); depois dele, pedido pago precisa de estorno integral (`aprovado` vai para
 * `estorno_pendente`). Qualquer outra combinação não tem destino (`null`): o pagamento não está
 * onde o pedido supõe.
 */
export function destinoDoPagamentoAoEncerrar(
  status: StatusPedido,
  situacao: SituacaoPagamentoPix,
): DestinoDoPagamento | null {
  if (status === 'aguardando_pagamento') {
    return situacao === 'pendente'
      ? { de: 'pendente', para: 'cancelado' }
      : null;
  }
  return situacao === 'aprovado'
    ? { de: 'aprovado', para: 'estorno_pendente' }
    : null;
}
