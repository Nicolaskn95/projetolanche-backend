import { criouUmDocumento } from '../../../../src/compartilhado/banco/criou-um-documento';

describe('criouUmDocumento (upsert)', () => {
  it('diz que criou quando o upsert inseriu um documento', () => {
    expect(criouUmDocumento({ upsertedCount: 1 })).toBe(true);
  });

  it('diz que não criou quando o documento já existia', () => {
    expect(criouUmDocumento({ upsertedCount: 0 })).toBe(false);
  });
});
