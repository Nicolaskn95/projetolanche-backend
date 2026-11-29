import { campoLigado } from '../../../../src/compartilhado/banco/campo-ligado';

describe('campoLigado (campo booleano que pode faltar no documento)', () => {
  it('é verdadeiro só quando o campo vale true', () => {
    expect(campoLigado(true)).toBe(true);
  });

  it('é falso quando o campo vale false', () => {
    expect(campoLigado(false)).toBe(false);
  });

  it('é falso quando o campo falta', () => {
    expect(campoLigado(undefined)).toBe(false);
  });
});
