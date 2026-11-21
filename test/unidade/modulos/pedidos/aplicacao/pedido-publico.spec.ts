import { pedidoPublicoDe } from '../../../../../src/modulos/pedidos/aplicacao/pedido-publico';
import type { Pedido } from '../../../../../src/modulos/pedidos/dominio/pedido';

const ITEM = {
  produtoId: 'p-1',
  nome: 'X-Burger',
  precoUnitario: 1500,
  quantidade: 1,
  observacao: null,
  opcoes: [],
  total: 1500,
};

const pedido = (campos: Partial<Pedido> = {}): Pedido => ({
  id: 'pedido-1',
  criadoEm: new Date('2026-11-20T22:00:00.000Z'),
  numero: 12,
  clienteId: 'c-1',
  cliente: { nome: 'Carla', whatsapp: '13999990000' },
  itens: [ITEM],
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

describe('pedidoPublicoDe (RF17)', () => {
  it('mostra ao cliente só o status, os itens, o total, o motivo e a previsão', () => {
    expect(pedidoPublicoDe(pedido())).toEqual({
      numero: 12,
      status: 'novo',
      tipo: 'retirada',
      tokenAcompanhamento: 'token',
      itens: [ITEM],
      total: 1500,
      motivoCancelamento: null,
      previsaoEm: null,
      podeCancelar: true,
    });
  });

  it('previsão em texto ISO 8601; cancelamento pelo cliente só antes da confirmação (RF19)', () => {
    expect(
      pedidoPublicoDe(
        pedido({
          status: 'cancelado',
          motivoCancelamento: 'Cancelado pela loja.',
          previsaoEm: new Date('2026-11-20T22:40:00.000Z'),
        }),
      ),
    ).toMatchObject({
      motivoCancelamento: 'Cancelado pela loja.',
      previsaoEm: '2026-11-20T22:40:00.000Z',
      podeCancelar: false,
    });
  });
});
