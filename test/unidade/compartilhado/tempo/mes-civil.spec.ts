import {
  intervaloDoMesNoFuso,
  mesCivilNoFuso,
} from '../../../../src/compartilhado/tempo/mes-civil';

const SP = 'America/Sao_Paulo';

describe('mesCivilNoFuso', () => {
  it.each([
    ['2026-12-01T02:59:59.999Z', '2026-11'],
    ['2026-12-01T03:00:00.000Z', '2026-12'],
    ['2026-12-01T00:30:00.000Z', '2026-11'],
    ['2027-01-01T02:00:00.000Z', '2026-12'],
    ['2026-02-10T12:00:00.000Z', '2026-02'],
  ])('%s em São Paulo é %s', (instante, mes) => {
    expect(mesCivilNoFuso(new Date(instante), SP)).toBe(mes);
  });

  it('em UTC, o mesmo instante já virou o mês', () => {
    expect(mesCivilNoFuso(new Date('2026-12-01T00:30:00.000Z'), 'UTC')).toBe(
      '2026-12',
    );
  });
});

describe('intervaloDoMesNoFuso', () => {
  it.each([
    ['2026-11', '2026-11-01T03:00:00.000Z', '2026-12-01T03:00:00.000Z'],
    ['2026-12', '2026-12-01T03:00:00.000Z', '2027-01-01T03:00:00.000Z'],
    ['2026-02', '2026-02-01T03:00:00.000Z', '2026-03-01T03:00:00.000Z'],
    ['2024-02', '2024-02-01T03:00:00.000Z', '2024-03-01T03:00:00.000Z'],
  ])('%s em São Paulo vai de %s até %s (fim exclusivo)', (mes, inicio, fim) => {
    expect(intervaloDoMesNoFuso(mes, SP)).toEqual({
      inicio: new Date(inicio),
      fim: new Date(fim),
    });
  });

  it('em UTC, começa à meia-noite UTC', () => {
    expect(intervaloDoMesNoFuso('2026-04', 'UTC')).toEqual({
      inicio: new Date('2026-04-01T00:00:00.000Z'),
      fim: new Date('2026-05-01T00:00:00.000Z'),
    });
  });
});
