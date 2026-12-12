import type {
  CriarPedidoEntrada,
  EnderecoEntrega,
  EntregaPedidoEntrada,
  FormaPagamento,
  ItemPedido,
  ModoEntrega,
  OrigemCancelamento,
  PrazoAceiteMinutos,
  PagamentoPedidoEntrada,
  StatusPedido,
  TipoEntrega,
} from '../../../contratos';
import type { ProdutoParaPedido } from '../../cardapio/dominio/produto-para-pedido';
import { itensDoPedido } from './carrinho';
import { pixIndisponivel } from '../../pagamentos/dominio/erros-pagamentos';
import type { CupomDoPedido, DescontoDoPedido } from './cupom-do-pedido';
import { prazoDeAceiteDe } from './prazo-aceite';
import { modoEntregaDiferente } from '../../entregas/dominio/entrega-raio';
import {
  calculoPorBairro,
  calculoPorRaio,
  garantirTaxaEsperada,
  type CalculoEntrega,
  type MedicaoRaio,
  type ZonaAplicada,
} from './calculo-entrega';
import {
  bairroNaoAtendido,
  enderecoForaDoRaio,
  lojaIndisponivel,
} from './erros-pedido';
import {
  calcularTotais,
  garantirPedidoMinimo,
  pagamentoDoPedido,
  somarSubtotal,
  type EntregaDoCalculo,
  type Totais,
} from './valores';

/** O que a criação do pedido leu no servidor: a loja, a zona do endereço e o cardápio. */
export interface ContextoDoPedido {
  /** Mensagem de LOJA_INDISPONIVEL; `null` quando a loja recebe pedidos. */
  readonly indisponibilidade: string | null;
  readonly pedidoMinimo: number;
  /** Prazo de aceite da loja neste instante (RF37), gravado se o pedido entrar em `novo`. */
  readonly prazoAceiteMinutos: PrazoAceiteMinutos;
  /** A loja está com o provedor PIX conectado (RF29). */
  readonly pixDisponivel: boolean;
  /** Como a loja calcula a taxa neste instante (RF11, p14). */
  readonly modoEntrega: ModoEntrega;
  /** A zona da cidade e do bairro do Delivery; `null` fora da área ou na Retirada. */
  readonly zona: ZonaAplicada | null;
  /** A taxa e a faixa do Delivery no modo raio; `null` fora do raio, na Retirada e no modo bairro. */
  readonly raio: MedicaoRaio | null;
  /** Os produtos da loja entre os do carrinho (CardapioParaPedido). */
  readonly produtos: readonly ProdutoParaPedido[];
}

/** O tipo e o endereço juntos: o endereço existe só no Delivery. */
type Entrega =
  | {
      readonly tipo: 'retirada';
      readonly endereco: null;
      readonly calculoEntrega: null;
    }
  | {
      readonly tipo: 'delivery';
      readonly endereco: EnderecoEntrega;
      readonly calculoEntrega: CalculoEntrega;
    };

/** O pedido conferido e calculado, ainda sem número, cliente e token. */
export type PedidoConferido = Entrega &
  Totais & {
    readonly itens: readonly ItemPedido[];
    readonly formaPagamento: FormaPagamento;
    /** Só no Dinheiro; `null` = sem troco (seção 5.3). */
    readonly trocoPara: number | null;
    /** O cupom aplicado (seção 11.29); `null` sem cupom. */
    readonly cupom: CupomDoPedido | null;
    readonly prazoAceiteMinutos: PrazoAceiteMinutos;
  };

/** O carrinho conferido (passos 4 a 6): o subtotal é o que o cupom do passo 6a avalia. */
export interface CarrinhoConferido {
  readonly entrega: Entrega;
  readonly calculo: EntregaDoCalculo;
  readonly itens: readonly ItemPedido[];
  readonly subtotal: number;
}

/** A taxa e a fotografia do cálculo do Delivery no modo bairro: bairro fora da área é BAIRRO_NAO_ATENDIDO. */
function aplicadaPorBairro(zona: ZonaAplicada | null) {
  if (zona === null) throw bairroNaoAtendido();
  return { taxa: zona.taxa, calculo: calculoPorBairro(zona) };
}

/** A taxa e a fotografia do cálculo do Delivery no modo raio: fora do raio é ENDERECO_FORA_DO_RAIO (p22). */
function aplicadaPorRaio(
  medicao: MedicaoRaio | null,
  pontoEntrega: NonNullable<DeliveryEntrada['pontoEntrega']>,
) {
  if (medicao === null) throw enderecoForaDoRaio();
  return { taxa: medicao.taxa, calculo: calculoPorRaio(medicao, pontoEntrega) };
}

type DeliveryEntrada = Extract<EntregaPedidoEntrada, { tipo: 'delivery' }>;

/**
 * Entrega do pedido, na ordem da seção 11.10: o modo (o `pontoEntrega` presente no bairro ou ausente
 * no raio é MODO_ENTREGA_DIFERENTE, S6-14), a disponibilidade e a taxa igual à que o cliente viu (p23).
 */
function entregaConferida(
  entrega: EntregaPedidoEntrada,
  contexto: Pick<ContextoDoPedido, 'modoEntrega' | 'zona' | 'raio'>,
): Pick<CarrinhoConferido, 'entrega' | 'calculo'> {
  if (entrega.tipo === 'retirada') {
    return {
      entrega: { tipo: 'retirada', endereco: null, calculoEntrega: null },
      calculo: entrega,
    };
  }
  const { pontoEntrega = null } = entrega;
  if ((contexto.modoEntrega === 'raio') !== (pontoEntrega !== null)) {
    throw modoEntregaDiferente();
  }
  const { taxa, calculo } =
    pontoEntrega === null
      ? aplicadaPorBairro(contexto.zona)
      : aplicadaPorRaio(contexto.raio, pontoEntrega);
  garantirTaxaEsperada(taxa, entrega.taxaEsperada);
  return {
    entrega: {
      tipo: 'delivery',
      endereco: entrega.endereco,
      calculoEntrega: calculo,
    },
    calculo: { tipo: 'delivery', taxaEntrega: taxa },
  };
}

/** Passo 4 da seção 11.10: a loja recebe pedidos (RF20); antes de qualquer cálculo de entrega. */
export function garantirLojaDisponivel(
  contexto: Pick<ContextoDoPedido, 'indisponibilidade'>,
): void {
  if (contexto.indisponibilidade !== null) {
    throw lojaIndisponivel(contexto.indisponibilidade);
  }
}

/**
 * Passos 5 e 6 da seção 11.10 do ARQUITETURA.md, depois de `garantirLojaDisponivel` (4), parando no
 * primeiro que falha: entrega atendida e com a taxa esperada no Delivery (5) e carrinho igual ao
 * cardápio (6). Tudo calculado com o que o servidor leu (RNF08).
 */
export function conferirCarrinho(
  entrada: Pick<CriarPedidoEntrada, 'itens' | 'entrega'>,
  contexto: Omit<ContextoDoPedido, 'indisponibilidade'>,
): CarrinhoConferido {
  const entrega = entregaConferida(entrada.entrega, contexto);
  const itens = itensDoPedido(entrada.itens, contexto.produtos);
  return { ...entrega, itens, subtotal: somarSubtotal(itens) };
}

/**
 * Passos 7 a 8a, depois do cupom (6a, seção 11.29): pedido mínimo sobre o subtotal antes do
 * desconto (7, seção 5.2), troco sobre o total com desconto (8) e PIX disponível (8a).
 */
export function conferirPedido(
  { entrega, calculo, itens, subtotal }: CarrinhoConferido,
  { desconto, cupom }: DescontoDoPedido,
  pagamento: PagamentoPedidoEntrada,
  contexto: Pick<
    ContextoDoPedido,
    'pedidoMinimo' | 'pixDisponivel' | 'prazoAceiteMinutos'
  >,
): PedidoConferido {
  const totais = calcularTotais(subtotal, calculo, desconto);
  garantirPedidoMinimo(subtotal, contexto.pedidoMinimo, entrega.tipo);
  const { forma, trocoPara } = pagamentoDoPedido(pagamento, totais.total);
  if (forma === 'pix' && !contexto.pixDisponivel) throw pixIndisponivel();
  return {
    ...entrega,
    itens,
    ...totais,
    formaPagamento: forma,
    trocoPara,
    cupom,
    prazoAceiteMinutos: contexto.prazoAceiteMinutos,
  };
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
  /**
   * Cópia do nome e do WhatsApp informados no checkout (RF04); `null` nos dois depois da exclusão
   * dos dados do cliente (RNF09).
   */
  readonly cliente: {
    readonly nome: string | null;
    readonly whatsapp: string | null;
  };
  readonly itens: readonly ItemPedido[];
  readonly tipo: TipoEntrega;
  /** Obrigatório no Delivery, `null` na Retirada. */
  readonly endereco: EnderecoEntrega | null;
  readonly subtotal: number;
  readonly desconto: number;
  /** Cópia do cupom aplicado (etapa 5); `null` sem cupom. */
  readonly cupom: CupomDoPedido | null;
  readonly taxaEntrega: number;
  /** Seção 4.10, p20: fotografia do cálculo da entrega; `null` na Retirada. Nunca atualizada depois. */
  readonly calculoEntrega: CalculoEntrega | null;
  readonly total: number;
  readonly formaPagamento: FormaPagamento;
  readonly trocoPara: number | null;
  readonly status: StatusPedido;
  readonly historicoStatus: readonly MudancaStatus[];
  readonly concluidoEm: Date | null;
  readonly motivoCancelamento: string | null;
  /** Seção 5.1: de onde veio o cancelamento; `null` fora de `cancelado` e nos anteriores à rc.3. */
  readonly origemCancelamento: OrigemCancelamento | null;
  /** Instante da passagem a `cancelado`; `null` fora de `cancelado` e nos anteriores à rc.3. */
  readonly canceladoEm: Date | null;
  /** RF37, seção 5.7: prazo da loja quando o pedido entrou em `novo`; `null` se nunca entrou. */
  readonly prazoAceiteMinutos: PrazoAceiteMinutos | null;
  /** RF37: instante em que o pedido em `novo` sem resposta é cancelado (entrada em `novo` + prazo). */
  readonly limiteAceiteEm: Date | null;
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

/** RF37, seção 5.7: o prazo conta da entrada em `novo`; quem nasce aguardando o PIX ainda não tem. */
function prazoDeAceite(
  status: StatusPedido,
  instante: Date,
  minutos: PrazoAceiteMinutos,
): Pick<PedidoNovo, 'prazoAceiteMinutos' | 'limiteAceiteEm'> {
  return status === 'novo'
    ? prazoDeAceiteDe(instante, minutos)
    : { prazoAceiteMinutos: null, limiteAceiteEm: null };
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
    origemCancelamento: null,
    canceladoEm: null,
    ...prazoDeAceite(status, instante, conferido.prazoAceiteMinutos),
    entregador: null,
    previsaoEm: null,
  };
}
