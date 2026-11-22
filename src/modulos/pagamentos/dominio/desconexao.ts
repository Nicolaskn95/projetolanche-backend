/**
 * A loja só desconecta o provedor PIX sem pagamento `pendente` (E3-6 (b), seção 11.15): pagamento
 * `pendente` é pedido em `aguardando_pagamento`, que ainda precisa das credenciais da loja.
 */
export function desconexaoPermitida(pagamentosPendentes: number): boolean {
  return pagamentosPendentes === 0;
}

/**
 * As credenciais da loja só servem a um pagamento da mesma conta do provedor (seção 11.15,
 * item 5): loja que reconectou outra conta conta como sem conexão para esse pagamento.
 */
export function credenciaisServemAoPagamento(
  idContaDaLoja: string,
  idContaDoPagamento: string,
): boolean {
  return idContaDaLoja === idContaDoPagamento;
}
