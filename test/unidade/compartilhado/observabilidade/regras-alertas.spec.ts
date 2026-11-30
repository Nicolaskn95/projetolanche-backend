import {
  alertaSuprimido,
  filaAcumulada,
  LIMITE_JOBS_ESPERANDO,
  LIMITE_RECUSAS_WEBHOOK,
  montarEmailAlerta,
  recusasPassaramDoLimite,
  SUPRESSAO_ALERTA_MS,
} from '../../../../src/compartilhado/observabilidade/regras-alertas';

const AGORA = new Date('2026-11-30T20:00:00.000Z');
const antes = (ms: number) => new Date(AGORA.getTime() - ms);
const MIN = 60_000;

describe('filaAcumulada (RNF13)', () => {
  it.each([
    [5 * MIN, false],
    [5 * MIN + 1, true],
  ])('job esperando há %i ms: %s', (espera, esperado) => {
    expect(
      filaAcumulada(
        { fila: 'f', esperando: 1, esperaDesde: antes(espera) },
        AGORA,
      ),
    ).toBe(esperado);
  });

  it.each([
    [LIMITE_JOBS_ESPERANDO, false],
    [LIMITE_JOBS_ESPERANDO + 1, true],
  ])('%i jobs esperando: %s', (esperando, esperado) => {
    expect(
      filaAcumulada({ fila: 'f', esperando, esperaDesde: antes(1000) }, AGORA),
    ).toBe(esperado);
  });

  it('fila vazia não acumula', () => {
    expect(
      filaAcumulada({ fila: 'f', esperando: 0, esperaDesde: null }, AGORA),
    ).toBe(false);
  });
});

describe('recusasPassaramDoLimite', () => {
  const recusas = (n: number, idadeMs = MIN) =>
    Array.from({ length: n }, () => antes(idadeMs));

  it('4 recusas na janela não passam; 5 passam', () => {
    expect(
      recusasPassaramDoLimite(recusas(LIMITE_RECUSAS_WEBHOOK - 1), AGORA),
    ).toBe(false);
    expect(
      recusasPassaramDoLimite(recusas(LIMITE_RECUSAS_WEBHOOK), AGORA),
    ).toBe(true);
  });

  it('recusa de mais de 10 minutos não conta', () => {
    expect(recusasPassaramDoLimite(recusas(5, 10 * MIN), AGORA)).toBe(true);
    expect(recusasPassaramDoLimite(recusas(5, 10 * MIN + 1), AGORA)).toBe(
      false,
    );
  });
});

describe('alertaSuprimido', () => {
  it('suprime dentro de 30 minutos e libera depois', () => {
    expect(alertaSuprimido(undefined, AGORA)).toBe(false);
    expect(alertaSuprimido(antes(SUPRESSAO_ALERTA_MS - 1), AGORA)).toBe(true);
    expect(alertaSuprimido(antes(SUPRESSAO_ALERTA_MS), AGORA)).toBe(false);
  });
});

describe('montarEmailAlerta', () => {
  it('traz problema, fila, quantidade, instante, tenantId e pedido', () => {
    const { assunto, texto } = montarEmailAlerta(
      {
        chave: 'c',
        problema: 'Fila acumulada',
        fila: 'envio-email',
        quantidade: 101,
        tenantId: 'loja-1',
        numeroPedido: 7,
      },
      AGORA,
    );
    expect(assunto).toBe('[Alerta] Fila acumulada');
    expect(texto).toBe(
      [
        'Problema: Fila acumulada',
        'Fila: envio-email',
        'Quantidade: 101',
        'Instante: 2026-11-30T20:00:00.000Z',
        'tenantId: loja-1',
        'Pedido: 7',
      ].join('\n'),
    );
  });

  it('omite o que não houver', () => {
    expect(montarEmailAlerta({ chave: 'c', problema: 'X' }, AGORA).texto).toBe(
      'Problema: X\nInstante: 2026-11-30T20:00:00.000Z',
    );
  });
});
