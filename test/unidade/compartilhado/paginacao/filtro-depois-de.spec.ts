import { filtroDepoisDe } from '../../../../src/compartilhado/paginacao/filtro-depois-de';

describe('filtroDepoisDe', () => {
  it('primeira página: nenhum filtro', () => {
    expect(filtroDepoisDe('criadoEm', null)).toEqual({});
  });

  it('depois da posição: data menor, ou a mesma data com _id menor', () => {
    const data = new Date('2026-11-20T22:00:00.000Z');

    expect(filtroDepoisDe('criadoEm', { data, id: 'abc' })).toEqual({
      $or: [
        { criadoEm: { $lt: data } },
        { criadoEm: data, _id: { $lt: 'abc' } },
      ],
    });
  });
});
