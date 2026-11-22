import { precisaRenovar } from '../../../../../src/modulos/pagamentos/dominio/credenciais';
import { validadeDoEstado } from '../../../../../src/modulos/pagamentos/dominio/estado-conexao';

const AGORA = new Date('2026-11-21T12:00:00.000Z');
const HORA = 3_600_000;

describe('precisaRenovar (seção 11.15)', () => {
  it('renova quando vence em menos de 24 horas', () => {
    expect(
      precisaRenovar(new Date(AGORA.getTime() + 24 * HORA - 1), AGORA),
    ).toBe(true);
  });

  it('não renova com exatamente 24 horas nem com mais', () => {
    expect(precisaRenovar(new Date(AGORA.getTime() + 24 * HORA), AGORA)).toBe(
      false,
    );
    expect(
      precisaRenovar(new Date(AGORA.getTime() + 90 * 24 * HORA), AGORA),
    ).toBe(false);
  });

  it('renova a credencial que já venceu', () => {
    expect(precisaRenovar(new Date(AGORA.getTime() - HORA), AGORA)).toBe(true);
  });
});

describe('validadeDoEstado (seção 11.15)', () => {
  it('vale 10 minutos a partir do instante dado', () => {
    expect(validadeDoEstado(AGORA)).toEqual(
      new Date('2026-11-21T12:10:00.000Z'),
    );
  });
});
