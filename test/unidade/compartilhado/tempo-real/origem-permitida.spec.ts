import { origemPermitida } from '../../../../src/compartilhado/tempo-real/origem-permitida';

const FRONTEND = 'http://localhost:3000';

describe('origemPermitida (RNF08)', () => {
  it('aceita a origem do front-end', () => {
    expect(origemPermitida(FRONTEND, FRONTEND)).toBe(true);
  });

  it.each(['http://localhost:3001', 'http://outro.exemplo', 'null'])(
    'recusa a origem %s',
    (origem) => {
      expect(origemPermitida(origem, FRONTEND)).toBe(false);
    },
  );

  it('aceita a requisição sem Origin, que não vem de outra página no navegador', () => {
    expect(origemPermitida(undefined, FRONTEND)).toBe(true);
  });
});
