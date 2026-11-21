import { dadosZonaEntrega } from '../../../../../src/modulos/entregas/dominio/zona-entrega';

describe('dadosZonaEntrega (zona de entrega, RF11)', () => {
  it('guarda cidade e bairro como vieram e o lugar normalizado para comparar', () => {
    expect(
      dadosZonaEntrega({ cidade: 'São Paulo', bairro: 'Belém', taxa: 700 }),
    ).toEqual({
      cidade: 'São Paulo',
      bairro: 'Belém',
      taxa: 700,
      lugar: { cidade: 'sao paulo', bairro: 'belem' },
    });
  });

  it('aceita taxa zero (entrega grátis)', () => {
    expect(
      dadosZonaEntrega({ cidade: 'Santos', bairro: 'Gonzaga', taxa: 0 }).taxa,
    ).toBe(0);
  });
});
