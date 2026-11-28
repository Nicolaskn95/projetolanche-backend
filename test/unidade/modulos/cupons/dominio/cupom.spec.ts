import { normalizarCodigoCupom } from '../../../../../src/modulos/cupons/dominio/cupom';

describe('normalizarCodigoCupom (seção 5.5: código sem diferenciar maiúsculas)', () => {
  it.each([
    ['bemvindo', 'BEMVINDO'],
    ['BemVindo10', 'BEMVINDO10'],
    ['  promo5 ', 'PROMO5'],
    ['JÁ', 'JÁ'],
  ])('%j vira %j', (digitado, esperado) => {
    expect(normalizarCodigoCupom(digitado)).toBe(esperado);
  });

  it('"bemvindo" e "BEMVINDO" são o mesmo código', () => {
    expect(normalizarCodigoCupom('bemvindo')).toBe(
      normalizarCodigoCupom('BEMVINDO'),
    );
  });
});
