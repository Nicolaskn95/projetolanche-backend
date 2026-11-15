import { atualizouUmDocumento } from '../../../../src/compartilhado/banco/atualizou-um-documento';

describe('atualizouUmDocumento (atualização condicional)', () => {
  it('diz que atualizou quando o filtro achou o documento', () => {
    expect(atualizouUmDocumento({ matchedCount: 1 })).toBe(true);
  });

  it('diz que não atualizou quando a pré-condição do filtro não valia mais', () => {
    expect(atualizouUmDocumento({ matchedCount: 0 })).toBe(false);
  });
});
