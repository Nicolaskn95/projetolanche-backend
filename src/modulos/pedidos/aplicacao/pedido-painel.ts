import type { PedidoPainel } from '../../../contratos';
import { converterSeExiste } from '../../../compartilhado/banco/converter-se-existe';
import { acoesDoLojista } from '../dominio/maquina-estados';
import type { PagamentoPixDoPedido } from '../dominio/pagamento-do-pedido';
import type { Pedido } from '../dominio/pedido';

/** `null` depois da exclusão dos dados do cliente (RNF09, seção 11.45). */
export function clientePainelDoPedido({
  nome,
  whatsapp,
}: Pedido['cliente']): PedidoPainel['cliente'] {
  return nome === null || whatsapp === null ? null : { nome, whatsapp };
}

const paraIso = (instante: Date): string => instante.toISOString();

/** RF37: `inicioEm` = `limiteAceiteEm` − `prazoAceiteMinutos`; `null` se nunca entrou em `novo`. */
function prazoAceitePainelDe({
  prazoAceiteMinutos,
  limiteAceiteEm,
}: Pedido): PedidoPainel['prazoAceite'] {
  if (prazoAceiteMinutos === null || limiteAceiteEm === null) return null;
  const inicio = limiteAceiteEm.getTime() - prazoAceiteMinutos * 60_000;
  return {
    minutos: prazoAceiteMinutos,
    inicioEm: new Date(inicio).toISOString(),
    limiteEm: limiteAceiteEm.toISOString(),
  };
}

/**
 * O pedido como o lojista o vê no Kanban (RF09): cliente, itens com observações, endereço, forma de
 * pagamento e troco a levar (seção 5.3), a situação do PIX (RF10, seção 11.16) e as ações
 * calculadas pela máquina de estados.
 */
export function pedidoPainelDe(
  pedido: Pedido,
  pagamento: PagamentoPixDoPedido | null,
): PedidoPainel {
  const { id, numero, status, tipo, cliente, endereco, total, trocoPara } =
    pedido;
  return {
    id,
    numero,
    status,
    tipo,
    criadoEm: pedido.criadoEm.toISOString(),
    cliente: clientePainelDoPedido(cliente),
    itens: [...pedido.itens],
    endereco,
    total,
    pagamento: {
      forma: pedido.formaPagamento,
      trocoPara,
      troco: converterSeExiste(trocoPara, (para) => para - total),
      pix: converterSeExiste(pagamento, ({ provedor, situacao }) => ({
        provedor,
        situacao,
      })),
    },
    entregador: converterSeExiste(
      pedido.entregador,
      ({ entregadorId, nome }) => ({
        id: entregadorId,
        nome,
      }),
    ),
    acoes: acoesDoLojista(status, tipo),
    origemCancelamento: pedido.origemCancelamento,
    canceladoEm: converterSeExiste(pedido.canceladoEm, paraIso),
    prazoAceite: prazoAceitePainelDe(pedido),
  };
}
