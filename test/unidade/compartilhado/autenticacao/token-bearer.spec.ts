import { extrairTokenBearer } from '../../../../src/compartilhado/autenticacao/token-bearer';

describe('extrairTokenBearer', () => {
  it('devolve o token do cabeçalho "Bearer <token>"', () => {
    expect(extrairTokenBearer('Bearer abc.def.ghi')).toBe('abc.def.ghi');
  });

  it.each([
    ['ausente', undefined],
    ['vazio', ''],
    ['com outro esquema', 'Basic abc'],
    ['sem token', 'Bearer '],
    ['com espaço no token', 'Bearer abc def'],
    ['com texto antes do esquema', 'x Bearer abc'],
    ['em minúsculas', 'bearer abc'],
  ])('devolve null ao cabeçalho %s', (_caso, cabecalho) => {
    expect(extrairTokenBearer(cabecalho)).toBeNull();
  });
});
