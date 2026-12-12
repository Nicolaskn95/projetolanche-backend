import type { PedidoDoCliente } from '../../../../../../src/modulos/clientes/aplicacao/portas/repositorio-clientes.porta';
import {
  atualizacaoDoPedido,
  opcoesDoPedido,
} from '../../../../../../src/modulos/clientes/infraestrutura/saida/atualizacao-do-pedido';

const INSTANTE = new Date('2026-11-20T22:00:00.000Z');
const PONTO = { latitude: -23.9608, longitude: -46.3336 };
const ENDERECO = {
  cep: '11010000',
  logradouro: 'Rua XV de Novembro',
  numero: '10',
  complemento: null,
  pontoReferencia: null,
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
  pontoEntrega: PONTO,
} as const;

const pedido = (campos: Partial<PedidoDoCliente> = {}): PedidoDoCliente => ({
  nome: 'Carla',
  ultimoPedidoEm: INSTANTE,
  enderecosNovos: [],
  pontoDoRepetido: null,
  ...campos,
});

describe('atualizacaoDoPedido e opcoesDoPedido (seção 4.7, p13, S6-10)', () => {
  it('endereço novo: soma o pedido e acrescenta o endereço, sem filtro de array', () => {
    const entrada = pedido({ enderecosNovos: [ENDERECO] });

    expect(atualizacaoDoPedido(entrada)).toEqual({
      $set: { nome: 'Carla', ultimoPedidoEm: INSTANTE },
      $inc: { totalPedidos: 1 },
      $push: { enderecos: { $each: [ENDERECO] } },
    });
    expect(opcoesDoPedido(entrada)).toEqual({});
  });

  it('endereço repetido: troca só o ponto do mesmo CEP, número e complemento, sem $push', () => {
    const entrada = pedido({
      pontoDoRepetido: {
        cep: '11010000',
        numero: '10',
        complemento: null,
        pontoEntrega: PONTO,
      },
    });

    expect(atualizacaoDoPedido(entrada)).toEqual({
      $set: {
        nome: 'Carla',
        ultimoPedidoEm: INSTANTE,
        'enderecos.$[repetido].pontoEntrega': PONTO,
      },
      $inc: { totalPedidos: 1 },
    });
    expect(opcoesDoPedido(entrada)).toEqual({
      arrayFilters: [
        {
          'repetido.cep': '11010000',
          'repetido.numero': '10',
          'repetido.complemento': null,
        },
      ],
    });
  });

  it('Retirada: só conta o pedido', () => {
    expect(atualizacaoDoPedido(pedido())).toEqual({
      $set: { nome: 'Carla', ultimoPedidoEm: INSTANTE },
      $inc: { totalPedidos: 1 },
    });
  });
});
