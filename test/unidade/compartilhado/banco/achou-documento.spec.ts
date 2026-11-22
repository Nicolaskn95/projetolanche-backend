import { achouDocumento } from '../../../../src/compartilhado/banco/achou-documento';

describe('achouDocumento (remoção ou leitura condicional)', () => {
  it('diz que achou quando o driver devolveu o documento', () => {
    expect(achouDocumento({ qualquer: 1 })).toBe(true);
  });

  it('diz que não achou quando o driver devolveu null', () => {
    expect(achouDocumento(null)).toBe(false);
  });
});
