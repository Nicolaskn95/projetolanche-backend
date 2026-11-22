import { entidadeDaLoja } from '../../../../src/compartilhado/banco/entidade-da-loja';

describe('entidadeDaLoja', () => {
  it('o _id vira id e o tenantId sai; os demais campos ficam como lidos', () => {
    expect(
      entidadeDaLoja({
        _id: 'cccccccccccccccccccccccc',
        tenantId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
        valor: 3500,
        situacao: 'pendente',
      }),
    ).toEqual({
      id: 'cccccccccccccccccccccccc',
      valor: 3500,
      situacao: 'pendente',
    });
  });
});
