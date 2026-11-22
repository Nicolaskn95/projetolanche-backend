import { pedidoPublicoDe } from '../../../../../src/modulos/pedidos/aplicacao/pedido-publico';
import {
  ITEM_DE_TESTE as ITEM,
  pedidoDeTeste as pedido,
} from '../../../../apoio/pedido-de-teste';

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
      pix: null,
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
