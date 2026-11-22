import {
  atrasoAte,
  ehUltimaTentativa,
  idJobEstorno,
  idJobExpiracao,
  JOBS_ESTORNOS_PIX,
  JOBS_WEBHOOKS_PIX,
  OPCOES_JOB_ESTORNOS_PIX,
  OPCOES_JOB_EXPIRACAO_PIX,
  FILA_ESTORNOS_PIX,
  FILA_EXPIRACAO_PIX,
  FILA_WEBHOOKS_PIX,
  FILA_CONEXOES_WHATSAPP,
  FILA_ENVIO_WHATSAPP,
  JOBS_CONEXOES_WHATSAPP,
  JOBS_ENVIO_WHATSAPP,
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

describe('jobs do PIX de B24 (seção 11.20)', () => {
  it('têm os nomes e o jobId do estorno sem dois-pontos', () => {
    expect(JOBS_WEBHOOKS_PIX.notificacaoPagamento).toBe(
      'notificacao-pagamento',
    );
    expect(JOBS_ESTORNOS_PIX.estornarPagamento).toBe('estornar-pagamento');
    expect(idJobEstorno('pag-1')).toBe('estornar-pag-1');
  });

  it('estorno: 6 tentativas a partir de 1 minuto, mantendo o restante do padrão', () => {
    expect(OPCOES_JOB_ESTORNOS_PIX).toEqual({
      attempts: 6,
      backoff: { type: 'exponential', delay: 60_000 },
      removeOnComplete: true,
      removeOnFail: 1000,
    });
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

describe('filas do WhatsApp (seção 11.26)', () => {
  it('têm os nomes das filas e dos jobs, sem dois-pontos', () => {
    expect([FILA_CONEXOES_WHATSAPP, FILA_ENVIO_WHATSAPP]).toEqual([
      'conexoes-whatsapp',
      'envio-whatsapp',
    ]);
    expect(Object.values(JOBS_CONEXOES_WHATSAPP)).toEqual([
      'atualizar-conexao',
      'qr-code',
      'varrer-conexoes',
    ]);
    expect(Object.values(JOBS_ENVIO_WHATSAPP)).toEqual([
      'mensagem-status',
      'mensagem-entregador',
    ]);
  });
});
