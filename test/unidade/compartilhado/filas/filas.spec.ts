import {
  ehUltimaTentativa,
  FILA_ESTORNOS_PIX,
  FILA_EXPIRACAO_PIX,
  FILA_WEBHOOKS_PIX,
} from '../../../../src/compartilhado/filas/filas';

describe('filas do PIX', () => {
  it('têm os nomes da seção 11.20, sem dois-pontos (o BullMQ os recusa)', () => {
    expect([FILA_WEBHOOKS_PIX, FILA_EXPIRACAO_PIX, FILA_ESTORNOS_PIX]).toEqual([
      'webhooks-pix',
      'expiracao-pix',
      'estornos-pix',
    ]);
  });
});

describe('ehUltimaTentativa', () => {
  it.each([
    [1, 6, false],
    [5, 6, false],
    [6, 6, true],
    [7, 6, true],
    [1, 1, true],
  ])('%i tentativas feitas de %i: %s', (feitas, permitidas, esperado) => {
    expect(ehUltimaTentativa(feitas, permitidas)).toBe(esperado);
  });
});
