import type { Pedido } from '../../src/modulos/pedidos/dominio/pedido';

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
  taxaEntrega: 0,
  total: 1500,
  formaPagamento: 'cartao_entrega',
  trocoPara: null,
  status: 'novo',
  historicoStatus: [],
  concluidoEm: null,
  motivoCancelamento: null,
  previsaoEm: null,
  tokenAcompanhamento: 'token',
  chaveIdempotencia: 'chave',
  ...campos,
});
