import type { PedidoPainel } from '../../../contratos';
import { converterSeExiste } from '../../../compartilhado/banco/converter-se-existe';
import { acoesDoLojista } from '../dominio/maquina-estados';
import type { Pedido } from '../dominio/pedido';

/**
 * O pedido como o lojista o vê no Kanban (RF09): cliente, itens com observações, endereço, forma de
 * pagamento e troco a levar (seção 5.3), e as ações calculadas pela máquina de estados.
 */
export function pedidoPainelDe(pedido: Pedido): PedidoPainel {
  const { id, numero, status, tipo, cliente, endereco, total, trocoPara } =
    pedido;
  return {
    id,
    numero,
    status,
    tipo,
    criadoEm: pedido.criadoEm.toISOString(),
    cliente: { ...cliente },
    itens: [...pedido.itens],
    endereco,
    total,
    pagamento: {
      forma: pedido.formaPagamento,
      trocoPara,
      troco: converterSeExiste(trocoPara, (para) => para - total),
      // B23 passa a preencher com o pagamento PIX do pedido.
      pix: null,
    },
    acoes: acoesDoLojista(status, tipo),
  };
}
