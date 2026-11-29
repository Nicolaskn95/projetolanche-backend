import { converterExistentes } from '../../../../src/compartilhado/banco/converter-existentes';

describe('converterExistentes', () => {
  it('converte os documentos e descarta os que a conversão recusa, na ordem', () => {
    const resultado = converterExistentes([1, 2, 3, 4], (n) =>
      n % 2 === 0 ? `par${n}` : null,
    );
    expect(resultado).toEqual(['par2', 'par4']);
  });

  it('devolve lista vazia sem documentos', () => {
    expect(converterExistentes([], () => 'x')).toEqual([]);
  });
});
