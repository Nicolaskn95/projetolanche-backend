import { dataCivilNoFuso } from '../../../../src/compartilhado/tempo/data-civil';

describe('dataCivilNoFuso', () => {
  it.each([
    ['2026-11-29T02:30:00.000Z', '2026-11-28'],
    ['2026-11-29T03:00:00.000Z', '2026-11-29'],
    ['2026-11-28T02:59:59.999Z', '2026-11-27'],
    ['2026-01-05T12:00:00.000Z', '2026-01-05'],
  ])('%s em São Paulo é %s', (instante, data) => {
    expect(dataCivilNoFuso(new Date(instante), 'America/Sao_Paulo')).toBe(data);
  });

  it('em UTC, o mesmo instante já virou o dia', () => {
    expect(dataCivilNoFuso(new Date('2026-11-29T02:30:00.000Z'), 'UTC')).toBe(
      '2026-11-29',
    );
  });
});
