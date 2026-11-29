import { exigirDocumento } from '../../../../src/compartilhado/banco/exigir-documento';

describe('exigirDocumento', () => {
  it('devolve o documento lido', () => {
    const documento = { id: 1 };
    expect(exigirDocumento(documento, 'faltou')).toBe(documento);
  });

  it('lança o erro com a mensagem quando o documento não existe', () => {
    expect(() => exigirDocumento(null, 'faltou')).toThrow('faltou');
  });
});
