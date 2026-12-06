import { pedidoPainelDe } from '../../../../../src/modulos/pedidos/aplicacao/pedido-painel';
import {
  ITEM_DE_TESTE as ITEM,
  PAGAMENTO_PIX_DE_TESTE as PIX,
  pedidoDeTeste as pedido,
} from '../../../../apoio/pedido-de-teste';

const ENDERECO = {
  cep: '11010000',
  logradouro: 'Rua XV de Novembro',
  numero: '10',
  complemento: null,
  pontoReferencia: 'Perto da praça',
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
} as const;

describe('pedidoPainelDe (RF09)', () => {
  it.each([
    [{ nome: null, whatsapp: null }, null],
    [{ nome: 'Carla', whatsapp: null }, null],
    [{ nome: null, whatsapp: '13999990000' }, null],
    [
      { nome: 'Carla', whatsapp: '13999990000' },
      { nome: 'Carla', whatsapp: '13999990000' },
    ],
  ])('cliente %j sai como %j (dados excluídos, RNF09)', (cliente, esperado) => {
    expect(pedidoPainelDe(pedido({ cliente }), null).cliente).toEqual(esperado);
  });

  it('cliente, itens, endereço, pagamento sem troco e as ações do status', () => {
    expect(pedidoPainelDe(pedido(), null)).toEqual({
      id: 'pedido-1',
      numero: 12,
      status: 'novo',
      tipo: 'retirada',
      criadoEm: '2026-11-20T22:00:00.000Z',
      cliente: { nome: 'Carla', whatsapp: '13999990000' },
      itens: [ITEM],
      endereco: null,
      total: 1500,
      pagamento: {
        forma: 'cartao_entrega',
        trocoPara: null,
        troco: null,
        pix: null,
      },
      entregador: null,
      acoes: {
        proximoStatus: 'confirmado',
        podeRecusar: true,
        podeCancelar: false,
      },
      origemCancelamento: null,
      canceladoEm: null,
      prazoAceite: null,
    });
  });

  it('RF37: o prazo de aceite sai com o início (limite menos minutos) e o limite', () => {
    expect(
      pedidoPainelDe(
        pedido({
          prazoAceiteMinutos: 15,
          limiteAceiteEm: new Date('2026-11-20T22:30:00.000Z'),
        }),
        null,
      ).prazoAceite,
    ).toEqual({
      minutos: 15,
      inicioEm: '2026-11-20T22:15:00.000Z',
      limiteEm: '2026-11-20T22:30:00.000Z',
    });
  });

  it('RF37: sem prazo ou sem limite gravado, o prazo de aceite sai nulo', () => {
    const limite = new Date('2026-11-20T22:30:00.000Z');

    expect(
      pedidoPainelDe(pedido({ limiteAceiteEm: limite }), null).prazoAceite,
    ).toBeNull();
    expect(
      pedidoPainelDe(pedido({ prazoAceiteMinutos: 15 }), null).prazoAceite,
    ).toBeNull();
  });

  it('seção 5.1: o cancelado sai com a origem e o instante do cancelamento', () => {
    expect(
      pedidoPainelDe(
        pedido({
          status: 'cancelado',
          origemCancelamento: 'lojista',
          canceladoEm: new Date('2026-11-20T22:40:00.000Z'),
        }),
        null,
      ),
    ).toMatchObject({
      origemCancelamento: 'lojista',
      canceladoEm: '2026-11-20T22:40:00.000Z',
    });
  });

  it('seção 5.3: no Dinheiro com troco para, o troco a levar é troco para − total', () => {
    expect(
      pedidoPainelDe(
        pedido({
          tipo: 'delivery',
          endereco: ENDERECO,
          formaPagamento: 'dinheiro',
          total: 3750,
          trocoPara: 5000,
        }),
        null,
      ),
    ).toMatchObject({
      endereco: ENDERECO,
      total: 3750,
      pagamento: { forma: 'dinheiro', trocoPara: 5000, troco: 1250 },
    });
  });

  it('RF10 e seção 11.16: no PIX, o provedor e a situação do pagamento, sem troco', () => {
    expect(
      pedidoPainelDe(
        pedido({ status: 'aguardando_pagamento', formaPagamento: 'pix' }),
        PIX,
      ).pagamento,
    ).toEqual({
      forma: 'pix',
      trocoPara: null,
      troco: null,
      pix: { provedor: 'mercado_pago', situacao: 'pendente' },
    });
  });
});
