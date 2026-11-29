import { filtroMaiorQue } from '../../../../src/compartilhado/paginacao/filtro-maior-que';

describe('filtroMaiorQue (varreduras em ordem crescente)', () => {
  it('primeira página: nenhum filtro', () => {
    expect(filtroMaiorQue('tenantId', null)).toEqual({});
  });

  it('páginas seguintes: só os depois da posição', () => {
    expect(filtroMaiorQue('_id', 'abc')).toEqual({ _id: { $gt: 'abc' } });
  });
});
