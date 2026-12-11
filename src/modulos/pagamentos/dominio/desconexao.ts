import type { ProvedorPix } from '../../../contratos';

/**
 * A loja só desconecta o provedor PIX sem pagamento `pendente` (E3-6 (b), seção 11.15): pagamento
 * `pendente` é pedido em `aguardando_pagamento`, que ainda precisa das credenciais da loja.
 */
export function desconexaoPermitida(pagamentosPendentes: number): boolean {
  return pagamentosPendentes === 0;
}

/** A conta no provedor: o mesmo `idConta` em provedores diferentes são contas diferentes (S5-2). */
export interface ContaPix {
  readonly provedor: ProvedorPix;
  readonly idConta: string;
}

/**
 * As credenciais da loja só servem a um pagamento da mesma conta do mesmo provedor (seção 11.15,
 * item 5; S5-2): loja que reconectou outra conta, ou a mesma conta em outro provedor, conta como
 * sem conexão para esse pagamento.
 */
export function credenciaisServemAoPagamento(
  contaDaLoja: ContaPix,
  contaDoPagamento: ContaPix,
): boolean {
  return (
    contaDaLoja.provedor === contaDoPagamento.provedor &&
    contaDaLoja.idConta === contaDoPagamento.idConta
  );
}
