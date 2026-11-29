import {
  converterStatusOrder,
  duracaoEmMinutos,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/conversoes-mercado-pago';

describe('duracaoEmMinutos', () => {
  it.each([
    [0, 31 * 60_000, 'PT31M'],
    [0, 31 * 60_000 + 1, 'PT32M'],
    [1000, 1000 + 60_000, 'PT1M'],
  ])('de %i a %i ms: %s', (de, ate, esperado) => {
    expect(duracaoEmMinutos(de, ate)).toBe(esperado);
  });
});

describe('converterStatusOrder (documentação de orders)', () => {
  it.each([
    ['action_required', 'waiting_transfer', 'pendente'],
    ['processed', 'accredited', 'aprovado'],
    ['refunded', 'refunded', 'estornado'],
    ['refunded', undefined, 'estornado'],
    ['processed', 'partially_refunded', 'outra'],
    ['processed', undefined, 'outra'],
    ['canceled', 'canceled', 'outra'],
    ['expired', 'expired', 'outra'],
    ['', undefined, 'outra'],
  ])('%j / %j vira %s', (status, detalhe, situacao) => {
    expect(converterStatusOrder(status, detalhe)).toBe(situacao);
  });
});
