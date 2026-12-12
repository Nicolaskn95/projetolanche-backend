import {
  DIGITANDO_MS,
  INTERVALO_ENVIO_MS,
  sortear,
} from '../../../../../src/modulos/whatsapp/dominio/ritmo-envio';

describe('ritmo dos envios (RNF04)', () => {
  it('sorteia só inteiros da faixa e alcança os dois extremos', () => {
    const sorteados = new Set(
      Array.from({ length: 500 }, () => sortear({ minimo: 1, maximo: 3 })),
    );

    expect([...sorteados].sort()).toEqual([1, 2, 3]);
  });

  it('intervalo e "digitando" somados deixam de 3 a 8 s entre dois textos da loja', () => {
    const variacao = DIGITANDO_MS.maximo - DIGITANDO_MS.minimo;

    expect(DIGITANDO_MS).toEqual({ minimo: 1000, maximo: 3000 });
    expect(INTERVALO_ENVIO_MS.minimo - variacao).toBe(3000);
    expect(INTERVALO_ENVIO_MS.maximo + variacao).toBe(8000);
  });
});
