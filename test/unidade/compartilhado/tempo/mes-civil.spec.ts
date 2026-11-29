import {
  inicioDoDiaSeguinteNoFuso,
  intervaloDoMesNoFuso,
  mesmoDiaNoMesSeguinte,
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

describe('mesmoDiaNoMesSeguinte (fuso de São Paulo)', () => {
  const SP = 'America/Sao_Paulo';
  const casos: [string, string, string][] = [
    ['dia comum', '2026-12-15T15:00:00.000Z', '2027-01-15T15:00:00.000Z'],
    [
      '31/01 vai para 28/02',
      '2027-01-31T15:00:00.000Z',
      '2027-02-28T15:00:00.000Z',
    ],
    [
      '31/01 vai para 29/02 no ano bissexto',
      '2028-01-31T15:00:00.000Z',
      '2028-02-29T15:00:00.000Z',
    ],
    ['virada do ano', '2026-12-31T15:00:00.000Z', '2027-01-31T15:00:00.000Z'],
    [
      '31/03 vai para 30/04',
      '2027-03-31T15:00:00.000Z',
      '2027-04-30T15:00:00.000Z',
    ],
    // 31/01 22:00 em São Paulo já é 01/02 no UTC: o dia é o de São Paulo.
    [
      'o dia é o do fuso, não o do UTC',
      '2027-02-01T01:00:00.000Z',
      '2027-03-01T01:00:00.000Z',
    ],
    [
      'mantém os milissegundos',
      '2026-11-29T10:20:30.456Z',
      '2026-12-29T10:20:30.456Z',
    ],
    // Meia-noite com fração de segundo: o dia não pode escorregar para o anterior.
    [
      'meia-noite com milissegundos',
      '2027-03-01T03:00:00.456Z',
      '2027-04-01T03:00:00.456Z',
    ],
  ];

  it.each(casos)('%s', (_nome, de, para) => {
    expect(mesmoDiaNoMesSeguinte(new Date(de), SP).toISOString()).toBe(para);
  });
});

describe('inicioDoDiaSeguinteNoFuso (fuso de São Paulo)', () => {
  it.each([
    ['no meio da tarde', '2026-12-10T15:30:00.000-03:00'],
    ['à meia-noite exata', '2026-12-10T00:00:00.000-03:00'],
    ['1 ms antes da meia-noite', '2026-12-10T23:59:59.999-03:00'],
    [
      'à noite, quando em UTC já é o dia seguinte',
      '2026-12-10T22:00:00.000-03:00',
    ],
  ])('%s: 00:00 do dia 11 em São Paulo', (_, instante) => {
    expect(inicioDoDiaSeguinteNoFuso(new Date(instante), SP)).toEqual(
      new Date('2026-12-11T00:00:00.000-03:00'),
    );
  });

  it('no último dia do mês, vira o dia 1 do mês seguinte', () => {
    expect(
      inicioDoDiaSeguinteNoFuso(new Date('2026-12-31T12:00:00.000-03:00'), SP),
    ).toEqual(new Date('2027-01-01T00:00:00.000-03:00'));
  });

  it('em UTC, é a meia-noite UTC', () => {
    expect(
      inicioDoDiaSeguinteNoFuso(new Date('2026-12-10T15:30:00.000Z'), 'UTC'),
    ).toEqual(new Date('2026-12-11T00:00:00.000Z'));
  });
});
