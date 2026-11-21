import {
  inicioDoDia,
  previsaoDoPedido,
} from '../../../../../src/modulos/pedidos/dominio/tempo-pedido';

const CONFIRMADO_EM = new Date('2026-11-20T22:10:30.000Z');
const TEMPOS = {
  tempoEstimadoEntregaMinutos: 45,
  tempoEstimadoRetiradaMinutos: 20,
};

describe('previsão (RF17, E2-2): confirmação + tempo do tipo do pedido', () => {
  it('no Delivery usa o tempo de entrega', () => {
    expect(previsaoDoPedido(CONFIRMADO_EM, 'delivery', TEMPOS)).toEqual(
      new Date('2026-11-20T22:55:30.000Z'),
    );
  });

  it('na Retirada usa o tempo de retirada', () => {
    expect(previsaoDoPedido(CONFIRMADO_EM, 'retirada', TEMPOS)).toEqual(
      new Date('2026-11-20T22:30:30.000Z'),
    );
  });

  it('sem tempo informado para o tipo, a previsão é null', () => {
    const semEntrega = { ...TEMPOS, tempoEstimadoEntregaMinutos: null };
    const semRetirada = { ...TEMPOS, tempoEstimadoRetiradaMinutos: null };
    expect(previsaoDoPedido(CONFIRMADO_EM, 'delivery', semEntrega)).toBeNull();
    expect(previsaoDoPedido(CONFIRMADO_EM, 'retirada', semEntrega)).toEqual(
      new Date('2026-11-20T22:30:30.000Z'),
    );
    expect(previsaoDoPedido(CONFIRMADO_EM, 'retirada', semRetirada)).toBeNull();
  });
});

describe('início do dia em America/Sao_Paulo (coluna Concluído, E2-3)', () => {
  it.each([
    // 21:00 de 20/11 em São Paulo.
    ['2026-11-21T00:00:00.000Z', '2026-11-20T03:00:00.000Z'],
    // 23:59:59.999 de 20/11 em São Paulo: 02:59 UTC já é dia 21, mas em São Paulo ainda é dia 20.
    ['2026-11-21T02:59:59.999Z', '2026-11-20T03:00:00.000Z'],
    // Meia-noite exata de 21/11 em São Paulo.
    ['2026-11-21T03:00:00.000Z', '2026-11-21T03:00:00.000Z'],
    // 00:00:01 de 21/11 em São Paulo.
    ['2026-11-21T03:00:01.000Z', '2026-11-21T03:00:00.000Z'],
    // Meio da tarde, com milissegundos.
    ['2026-11-21T18:45:12.345Z', '2026-11-21T03:00:00.000Z'],
    // Virada de ano.
    ['2027-01-01T02:30:00.000Z', '2026-12-31T03:00:00.000Z'],
  ])('%s começa o dia em %s', (instante, inicio) => {
    expect(inicioDoDia(new Date(instante))).toEqual(new Date(inicio));
  });
});
