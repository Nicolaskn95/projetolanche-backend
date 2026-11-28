import { VALOR_MAXIMO_CENTAVOS } from '../../../../src/contratos';
import { formatarReais } from '../../../../src/compartilhado/formatacao/reais';

describe('formatarReais (mensagens em "R$ 1.234,56")', () => {
  it.each([
    [0, 'R$ 0,00'],
    [5, 'R$ 0,05'],
    [750, 'R$ 7,50'],
    [2000, 'R$ 20,00'],
    [123456, 'R$ 1.234,56'],
    [VALOR_MAXIMO_CENTAVOS, 'R$ 100.000,00'],
  ])('%i centavos = %s', (centavos, texto) => {
    expect(formatarReais(centavos)).toBe(texto);
  });
});
