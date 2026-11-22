import type { PedidoPublico } from '../../../contratos';
import { converterSeExiste } from '../../../compartilhado/banco/converter-se-existe';
import { clientePodeCancelar } from '../dominio/maquina-estados';
import type { Pedido } from '../dominio/pedido';

/** O pedido como o cliente final o vê (RF17), com as datas em texto ISO 8601 (seção 1.4). */
export function pedidoPublicoDe(pedido: Pedido): PedidoPublico {
  const { numero, status, tipo, tokenAcompanhamento, total } = pedido;
  return {
    numero,
    status,
    tipo,
    tokenAcompanhamento,
    itens: [...pedido.itens],
    total,
    motivoCancelamento: pedido.motivoCancelamento,
    previsaoEm: converterSeExiste(pedido.previsaoEm, (previsao) =>
      previsao.toISOString(),
    ),
    podeCancelar: clientePodeCancelar(status),
    // B23 passa a preencher com o Copia e Cola do pedido aguardando pagamento.
    pix: null,
  };
}
