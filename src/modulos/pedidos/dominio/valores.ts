import {
  VALOR_MAXIMO_CENTAVOS,
  type PagamentoPedido,
  type PagamentoPedidoEntrada,
  type TipoEntrega,
} from '../../../contratos';
import {
  pedidoMinimoNaoAtingido,
  totalAcimaDoMaximo,
  trocoInsuficiente,
} from './erros-pedido';

/**
 * Valores do pedido, em centavos inteiros e sempre a partir do cardápio e da zona lidos no servidor
 * (seções 5.2 e 5.3; ARQUITETURA.md, seção 11.10). Nada que o navegador envia entra na conta.
 */

/** Preço de uma unidade: preço base + soma dos adicionais escolhidos. */
export function precoUnitario(
  precoBase: number,
  opcoes: readonly { readonly precoAdicional: number }[],
): number {
  return opcoes.reduce(
    (soma, { precoAdicional }) => soma + precoAdicional,
    precoBase,
  );
}

/** Total do item: preço unitário × quantidade. */
export function totalDoItem(precoUnitario: number, quantidade: number): number {
  return precoUnitario * quantidade;
}

/** A taxa existe só no Delivery: a da zona do endereço no momento da criação. */
export type EntregaDoCalculo =
  | { readonly tipo: 'retirada' }
  | { readonly tipo: 'delivery'; readonly taxaEntrega: number };

export interface Totais {
  readonly subtotal: number;
  /** Sempre 0 até a etapa 5 (cupom). */
  readonly desconto: number;
  readonly taxaEntrega: number;
  /** subtotal − desconto + taxa de entrega. */
  readonly total: number;
}

/** Total acima de VALOR_MAXIMO_CENTAVOS: VALIDACAO no campo `itens`. */
export function calcularTotais(
  itens: readonly { readonly total: number }[],
  entrega: EntregaDoCalculo,
): Totais {
  const subtotal = itens.reduce((soma, { total }) => soma + total, 0);
  const taxaEntrega = entrega.tipo === 'delivery' ? entrega.taxaEntrega : 0;
  // Desconto é sempre 0 até a etapa 5 (cupom): total = subtotal − 0 + taxa.
  const total = subtotal + taxaEntrega;
  if (total > VALOR_MAXIMO_CENTAVOS) throw totalAcimaDoMaximo();
  return { subtotal, desconto: 0, taxaEntrega, total };
}

/**
 * Pagamento como o pedido guarda (seção 5.3): no Dinheiro, "troco para" maior ou igual ao total
 * (igual = troco zero), senão TROCO_INSUFICIENTE; troco a levar = troco para − total.
 */
export function pagamentoDoPedido(
  pagamento: PagamentoPedidoEntrada,
  total: number,
): Omit<PagamentoPedido, 'pix'> {
  const trocoPara = pagamento.forma === 'dinheiro' ? pagamento.trocoPara : null;
  if (trocoPara === null) {
    return { forma: pagamento.forma, trocoPara: null, troco: null };
  }
  if (trocoPara < total) throw trocoInsuficiente(total);
  return { forma: pagamento.forma, trocoPara, troco: trocoPara - total };
}

/** Pedido mínimo sobre o subtotal (RF25), só no Delivery (E2-5). Mínimo zero nunca recusa. */
export function garantirPedidoMinimo(
  subtotal: number,
  pedidoMinimo: number,
  tipo: TipoEntrega,
): void {
  if (tipo === 'delivery' && subtotal < pedidoMinimo) {
    throw pedidoMinimoNaoAtingido(pedidoMinimo - subtotal, pedidoMinimo);
  }
}
