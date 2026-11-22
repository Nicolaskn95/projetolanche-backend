import {
  atrasoAte,
  ehUltimaTentativa,
  idJobExpiracao,
  OPCOES_JOB_EXPIRACAO_PIX,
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

describe('job de expiração do PIX (seção 11.20)', () => {
  it('jobId expirar-<pagamentoId>, sem dois-pontos', () => {
    expect(idJobExpiracao('665f1c2e')).toBe('expirar-665f1c2e');
  });

  it('5 tentativas, com intervalo crescente a partir de 30 s', () => {
    expect(OPCOES_JOB_EXPIRACAO_PIX).toMatchObject({
      attempts: 5,
      backoff: { type: 'exponential', delay: 30_000 },
    });
  });
});

describe('atrasoAte', () => {
  const AGORA = new Date('2026-11-21T22:00:00.000Z');

  it('espera até o instante', () => {
    expect(atrasoAte(new Date('2026-11-21T22:15:00.000Z'), AGORA)).toBe(
      900_000,
    );
  });

  it('instante já passado ou igual: roda agora', () => {
    expect(atrasoAte(new Date('2026-11-21T21:59:59.000Z'), AGORA)).toBe(0);
    expect(atrasoAte(AGORA, AGORA)).toBe(0);
  });
});
