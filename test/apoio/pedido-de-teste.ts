import type { Pedido } from '../../src/modulos/pedidos/dominio/pedido';
import type { PagamentoPixDoPedido } from '../../src/modulos/pedidos/dominio/pagamento-do-pedido';

export const ITEM_DE_TESTE = {
  produtoId: 'p-1',
  nome: 'X-Burger',
  precoUnitario: 1500,
  quantidade: 1,
  observacao: null,
  opcoes: [],
  total: 1500,
};

/** Pedido gravado de Retirada, no `novo`, com os campos trocados pelo teste. */
export const pedidoDeTeste = (campos: Partial<Pedido> = {}): Pedido => ({
  id: 'pedido-1',
  criadoEm: new Date('2026-11-20T22:00:00.000Z'),
  numero: 12,
  clienteId: 'c-1',
  cliente: { nome: 'Carla', whatsapp: '13999990000' },
  itens: [ITEM_DE_TESTE],
  tipo: 'retirada',
  endereco: null,
  subtotal: 1500,
  desconto: 0,
  cupom: null,
  taxaEntrega: 0,
  calculoEntrega: null,
  total: 1500,
  formaPagamento: 'cartao_entrega',
  trocoPara: null,
  status: 'novo',
  historicoStatus: [],
  concluidoEm: null,
  motivoCancelamento: null,
  origemCancelamento: null,
  canceladoEm: null,
  prazoAceiteMinutos: null,
  limiteAceiteEm: null,
  entregador: null,
  previsaoEm: null,
  tokenAcompanhamento: 'token',
  chaveIdempotencia: 'chave',
  ...campos,
});

/** Pagamento PIX pendente de um pedido, como `PagamentosPix.buscarPorPedido` devolve. */
export const PAGAMENTO_PIX_DE_TESTE: PagamentoPixDoPedido = {
  provedor: 'mercado_pago',
  situacao: 'pendente',
  copiaECola: '00020126580014br.gov.bcb.pix-teste',
  expiraEm: new Date('2026-11-20T22:15:00.000Z'),
};
