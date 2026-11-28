import { removeuUmDocumento } from '../../../../src/compartilhado/banco/removeu-um-documento';

describe('removeuUmDocumento (seção 9.4)', () => {
  it.each([
    [0, false],
    [1, true],
    [2, false],
  ])('com deletedCount %i responde %s', (deletedCount, esperado) => {
    expect(removeuUmDocumento({ deletedCount })).toBe(esperado);
  });
});
