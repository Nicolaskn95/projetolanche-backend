import type {
  CriarPedidoEntrada,
  EnderecoEntrega,
  EntregaPedidoEntrada,
  FormaPagamento,
  ItemPedido,
  StatusPedido,
  TipoEntrega,
} from '../../../contratos';
import type { ProdutoParaPedido } from '../../cardapio/dominio/produto-para-pedido';
import { itensDoPedido } from './carrinho';
import { pixIndisponivel } from '../../pagamentos/dominio/erros-pagamentos';
import { bairroNaoAtendido, lojaIndisponivel } from './erros-pedido';
import {
  calcularTotais,
  garantirPedidoMinimo,
  pagamentoDoPedido,
  type EntregaDoCalculo,
  type Totais,
} from './valores';

/** O que a criação do pedido leu no servidor: a loja, a zona do endereço e o cardápio. */
export interface ContextoDoPedido {
  /** Mensagem de LOJA_INDISPONIVEL; `null` quando a loja recebe pedidos. */
  readonly indisponibilidade: string | null;
  readonly pedidoMinimo: number;
  /** A loja está com o provedor PIX conectado (RF29). */
  readonly pixDisponivel: boolean;
  /** A zona da cidade e do bairro do Delivery; `null` fora da área ou na Retirada. */
  readonly zona: { readonly taxa: number } | null;
  /** Os produtos da loja entre os do carrinho (CardapioParaPedido). */
  readonly produtos: readonly ProdutoParaPedido[];
}

/** O tipo e o endereço juntos: o endereço existe só no Delivery. */
type Entrega =
  | { readonly tipo: 'retirada'; readonly endereco: null }
  | { readonly tipo: 'delivery'; readonly endereco: EnderecoEntrega };

/** O pedido conferido e calculado, ainda sem número, cliente e token. */
export type PedidoConferido = Entrega &
  Totais & {
    readonly itens: readonly ItemPedido[];
    readonly formaPagamento: FormaPagamento;
    /** Só no Dinheiro; `null` = sem troco (seção 5.3). */
    readonly trocoPara: number | null;
  };

function entregaConferida(
  entrega: EntregaPedidoEntrada,
  zona: ContextoDoPedido['zona'],
): Entrega & { readonly calculo: EntregaDoCalculo } {
  if (entrega.tipo === 'retirada') {
    return { tipo: 'retirada', endereco: null, calculo: entrega };
  }
  if (zona === null) throw bairroNaoAtendido();
  return {
    tipo: 'delivery',
    endereco: entrega.endereco,
    calculo: { tipo: 'delivery', taxaEntrega: zona.taxa },
  };
}

/**
 * Conferências da criação, na ordem da seção 11.10 do ARQUITETURA.md, parando na primeira que
 * falha: loja recebendo pedidos (passo 4), bairro atendido no Delivery (5), carrinho igual ao
 * cardápio (6), pedido mínimo (7), troco (8) e PIX disponível (8a). Tudo calculado com o que o servidor leu (RNF08).
 */
export function conferirPedido(
  entrada: Pick<CriarPedidoEntrada, 'itens' | 'entrega' | 'pagamento'>,
  contexto: ContextoDoPedido,
): PedidoConferido {
  if (contexto.indisponibilidade !== null) {
    throw lojaIndisponivel(contexto.indisponibilidade);
  }
  const { calculo, ...entrega } = entregaConferida(
    entrada.entrega,
    contexto.zona,
  );
  const itens = itensDoPedido(entrada.itens, contexto.produtos);
  const totais = calcularTotais(itens, calculo);
  garantirPedidoMinimo(totais.subtotal, contexto.pedidoMinimo, entrega.tipo);
  const { forma, trocoPara } = pagamentoDoPedido(
    entrada.pagamento,
    totais.total,
  );
  if (forma === 'pix' && !contexto.pixDisponivel) throw pixIndisponivel();
  return { ...entrega, itens, ...totais, formaPagamento: forma, trocoPara };
}

/** Um registro por mudança de status, com data e hora (seção 5.1). */
export interface MudancaStatus {
  readonly status: StatusPedido;
  readonly em: Date;
}

/** Cópia do entregador gravada no despacho (seção 4.10, RF28): mudar o cadastro depois não altera o pedido. */
export interface EntregadorDoPedido {
  readonly entregadorId: string;
  readonly nome: string;
  readonly whatsapp: string;
}

/** Pedido a gravar (ARQUITETURA-BANCO.md, seção 4.10). */
export interface PedidoNovo {
  readonly numero: number;
  readonly clienteId: string;
  /** Cópia do nome e do WhatsApp informados no checkout (RF04). */
  readonly cliente: { readonly nome: string; readonly whatsapp: string };
  readonly itens: readonly ItemPedido[];
  readonly tipo: TipoEntrega;
  /** Obrigatório no Delivery, `null` na Retirada. */
  readonly endereco: EnderecoEntrega | null;
  readonly subtotal: number;
  readonly desconto: number;
  readonly taxaEntrega: number;
  readonly total: number;
  readonly formaPagamento: FormaPagamento;
  readonly trocoPara: number | null;
  readonly status: StatusPedido;
  readonly historicoStatus: readonly MudancaStatus[];
  readonly concluidoEm: Date | null;
  readonly motivoCancelamento: string | null;
  /** Gravado no despacho com entregador (RF28); `null` sem entregador. */
  readonly entregador: EntregadorDoPedido | null;
  /** Gravada na confirmação (RF17, E2-2). */
  readonly previsaoEm: Date | null;
  readonly tokenAcompanhamento: string;
  readonly chaveIdempotencia: string;
}

/** Pedido gravado. */
export interface Pedido extends PedidoNovo {
  readonly id: string;
  readonly criadoEm: Date;
}

/**
 * O pedido PIX nasce aguardando o pagamento (seção 11.16, passo 9); Dinheiro e Cartão na Entrega
 * nascem `novo` (seção 11.10).
 */
export function statusInicial(forma: FormaPagamento): StatusPedido {
  return forma === 'pix' ? 'aguardando_pagamento' : 'novo';
}

/**
 * Pedido recém-criado (seção 11.10, "Pedido gravado"): o status inicial da forma de pagamento com o
 * registro inicial no histórico, sem previsão (só na confirmação), sem motivo e sem conclusão.
 */
export function novoPedido({
  conferido,
  instante,
  ...dados
}: Pick<
  PedidoNovo,
  | 'numero'
  | 'clienteId'
  | 'cliente'
  | 'tokenAcompanhamento'
  | 'chaveIdempotencia'
> & {
  readonly conferido: PedidoConferido;
  readonly instante: Date;
}): PedidoNovo {
  const status = statusInicial(conferido.formaPagamento);
  return {
    ...conferido,
    ...dados,
    status,
    historicoStatus: [{ status, em: instante }],
    concluidoEm: null,
    motivoCancelamento: null,
    entregador: null,
    previsaoEm: null,
  };
}
