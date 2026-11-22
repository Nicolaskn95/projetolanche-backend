import type { PedidoPublico } from '../../../contratos';
import { converterSeExiste } from '../../../compartilhado/banco/converter-se-existe';
import { clientePodeCancelar } from '../dominio/maquina-estados';
import {
  pixParaCliente,
  type PagamentoPixDoPedido,
} from '../dominio/pagamento-do-pedido';
import type { Pedido } from '../dominio/pedido';

/**
 * O pedido como o cliente final o vê (RF17), com as datas em texto ISO 8601 (seção 1.4), e o PIX a
 * pagar enquanto ele aguarda o pagamento (RF06, seção 11.16).
 */
export function pedidoPublicoDe(
  pedido: Pedido,
  pagamento: PagamentoPixDoPedido | null,
): PedidoPublico {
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
    pix: converterSeExiste(
      pixParaCliente(status, pagamento),
      ({ copiaECola, expiraEm }) => ({
        copiaECola,
        expiraEm: expiraEm.toISOString(),
      }),
    ),
  };
}
