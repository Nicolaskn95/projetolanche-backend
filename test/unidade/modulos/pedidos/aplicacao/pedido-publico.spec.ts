import { pedidoPublicoDe } from '../../../../../src/modulos/pedidos/aplicacao/pedido-publico';
import {
  ITEM_DE_TESTE as ITEM,
  PAGAMENTO_PIX_DE_TESTE as PIX,
  pedidoDeTeste as pedido,
} from '../../../../apoio/pedido-de-teste';

describe('pedidoPublicoDe (RF17)', () => {
  it('mostra ao cliente só o status, os itens, o total, o motivo e a previsão', () => {
    expect(pedidoPublicoDe(pedido(), null)).toEqual({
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
        null,
      ),
    ).toMatchObject({
      motivoCancelamento: 'Cancelado pela loja.',
      previsaoEm: '2026-11-20T22:40:00.000Z',
      podeCancelar: false,
    });
  });

  it('RF06: aguardando o pagamento PIX pendente, o Copia e Cola e a validade em ISO 8601', () => {
    expect(
      pedidoPublicoDe(
        pedido({ status: 'aguardando_pagamento', formaPagamento: 'pix' }),
        PIX,
      ),
    ).toMatchObject({
      status: 'aguardando_pagamento',
      podeCancelar: true,
      pix: { copiaECola: PIX.copiaECola, expiraEm: '2026-11-20T22:15:00.000Z' },
    });
  });

  it('seção 11.16: pago, o PIX não aparece mais ao cliente', () => {
    expect(
      pedidoPublicoDe(pedido({ formaPagamento: 'pix' }), {
        ...PIX,
        situacao: 'aprovado',
      }).pix,
    ).toBeNull();
  });
});
